import { basename } from 'node:path/posix';
import { child, children, flatten, nameOf, references, type Module, type Node, type Project, type Source, type Violation } from '../project.ts';
import { importedFrom, typeName } from './contract.ts';

const CLOCKS = new Set(['Date', 'performance']);
/** Syntax that only states facts. Anything else is logic. */
const FACTS = /^(Object|Array|Unary|Member)Expression$|^(Property|SpreadElement|Literal|Identifier)$/;

const camel = (file: string) => basename(file, '.ts').replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

/** The one constant a file exports, if that is all it holds. */
function onlyExport(source: Source): Node | undefined {
  const [line, ...rest] = source.body.filter((n) => n.type !== 'ImportDeclaration');
  const [constant, ...others] = children(child(line, 'declaration'), 'declarations');
  return rest.length || others.length || line?.type !== 'ExportNamedDeclaration' ? undefined : constant;
}

/** The things in other files that this file builds on. */
function bases(source: Source): string[] {
  const imported = new Set(source.body
    .filter((n) => n.type === 'ImportDeclaration' && n['importKind'] !== 'type')
    .flatMap((n) => children(n, 'specifiers').map((s) => nameOf(child(s, 'local')))));
  const value = flatten(child(onlyExport(source), 'init'));
  return [...new Set(references(source).filter((n) => value.includes(n)).map(nameOf))].filter((name) => name !== undefined && imported.has(name)).map(String);
}

/** One file per thing, named after it, holding only facts. One more file lists them all. */
function checkData(module: Module): Violation[] {
  const found: Violation[] = [];
  const file = (name: string | undefined) => module.src.find((s) => s.path === `${module.folder}/src/${name}`);
  const contract = file('contract.ts');
  const index = file('index.ts');
  const list = file(nameOf(child(index?.body[1], 'source'))?.slice(2));
  const things = module.src.filter((s) => s !== contract && s !== index && s !== list);
  const byName = new Map(things.map((s) => [camel(s.path), s]));
  const listed = list ? bases(list) : [];

  for (const node of contract?.nodes ?? [])
    if (contract && /^TS(MethodSignature|FunctionType)$/.test(node.type)) found.push({ rule: 'kind', where: contract.at(node), why: 'data has no behaviour' });

  const entries = children(child(list && onlyExport(list), 'init'), 'properties');
  if (list && (!entries.length || entries.some((entry) => entry['shorthand'] !== true)))
    found.push({ rule: 'kind', where: list.path, why: 'the list only names things: { knight, soldier }' });

  for (const source of module.src)
    for (const node of source.nodes)
      if (node.type === 'ImportSpecifier' && nameOf(child(node, 'imported')) !== nameOf(child(node, 'local')))
        found.push({ rule: 'kind', where: source.at(node), why: 'keep the name of a thing the same everywhere' });

  for (const thing of things) {
    const report = (why: string) => found.push({ rule: 'kind', where: thing.path, why });
    const constant = onlyExport(thing);
    if (!constant) { report('one file holds one thing'); continue; }
    const value = child(constant, 'init');
    const type = typeName(child(child(constant, 'id'), 'typeAnnotation'));
    if (nameOf(child(constant, 'id')) !== camel(thing.path)) report(`must be named ${camel(thing.path)}, like its file`);
    if (!type || !importedFrom(thing, './contract.ts').includes(type)) report('needs a type from the contract');
    if (value?.type !== 'ObjectExpression' || flatten(value).some((n) => !FACTS.test(n.type))) report('state facts only, no logic or calculations');
    if (!listed.includes(camel(thing.path))) report(`is missing from ${list?.path ?? 'the list'}`);
    const from = bases(thing);
    if (from.length > 1) report(`builds on ${from.join(' and ')}, choose one`);
    for (const base of from) {
      const source = byName.get(base);
      if (source && bases(source).length) report(`builds on ${base}, which already builds on something else`);
    }
  }
  return found;
}

/** Libraries give the same answer for the same input, always. */
function checkLibrary(module: Module): Violation[] {
  return module.src.flatMap((source) => references(source)
    .filter((node) => CLOCKS.has(nameOf(node) ?? ''))
    .map((node) => ({ rule: 'impure', where: source.at(node), why: 'a library cannot read the clock, take the time as input' })));
}

export function kinds(project: Project): Violation[] {
  return project.modules.flatMap((module) =>
    module.kind === 'data' ? checkData(module) : module.kind === 'library' ? checkLibrary(module) : []);
}
