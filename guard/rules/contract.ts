import { child, children, flatten, nameOf, type Module, type Node, type Project, type Source, type Violation } from '../project.ts';

const WRITABLE = /^(Array|Map|Set|WeakMap|WeakSet|(Big)?(Int|Uint|Float)\d+(Clamped)?Array|ArrayBuffer|DataView)$/;

export const importedFrom = (source: Source, file: string) => source.body
  .filter((n) => n.type === 'ImportDeclaration' && nameOf(child(n, 'source')) === file)
  .flatMap((n) => children(n, 'specifiers').map((s) => nameOf(child(s, 'local'))));

/** contract.ts holds only types, and everything in them is read-only. */
function checkContract(source: Source, report: (node: Node, why: string) => void): void {
  for (const node of source.body) {
    const typeOnly = node.type === 'ImportDeclaration' ? node['importKind'] === 'type'
      : node.type === 'ExportNamedDeclaration' && node['exportKind'] === 'type';
    if (!typeOnly) report(node, 'contract.ts may only contain exported types');
    if (nameOf(child(node, 'source'))?.startsWith('.')) report(node, 'a contract cannot depend on internals');
  }
  const readonlyLists = new Set(source.nodes
    .filter((n) => n.type === 'TSTypeOperator' && n['operator'] === 'readonly')
    .map((n) => child(n, 'typeAnnotation')?.start));
  for (const node of source.nodes) {
    if (node.type === 'TSPropertySignature' && node['readonly'] !== true) report(node, 'contract properties must be readonly');
    if ((node.type === 'TSArrayType' || node.type === 'TSTupleType') && !readonlyLists.has(node.start)) report(node, 'use a readonly list');
    const name = node.type === 'TSTypeReference' ? nameOf(child(node, 'typeName')) : undefined;
    if (name && WRITABLE.test(name)) report(node, `${name} is writable, use ArrayLike or a Readonly type`);
  }
}

const PLAIN = new Set(['TSNumberKeyword', 'TSStringKeyword', 'TSBooleanKeyword']);

/** Modules that run every step hand out whole arrays of plain values, never a list of objects. */
function checkSpeed(source: Source, report: (node: Node, why: string) => void): void {
  for (const member of source.nodes) {
    const out = child(member, member.type === 'TSMethodSignature' ? 'returnType' : member.type === 'TSPropertySignature' ? 'typeAnnotation' : '');
    for (const node of flatten(out)) {
      const list = /^(ReadonlyArray|ArrayLike|Iterable)$/.test(nameOf(child(node, 'typeName')) ?? '');
      const item = node.type === 'TSArrayType' ? child(node, 'elementType') : list ? children(child(node, 'typeArguments'), 'params')[0] : undefined;
      if (item && !PLAIN.has(item.type)) report(node, 'one object per item is slow, hand out one array per value');
    }
  }
}

type Report = (node: Node | undefined, why: string) => void;

export const typeName = (annotation: Node | undefined) => nameOf(child(child(annotation, 'typeAnnotation'), 'typeName'));

/** The first line of index.ts always exports the contract. What follows depends on the kind of module. */
function checkIndex(module: Module, source: Source, report: Report): void {
  const [types, ...exports] = source.body;
  if (types?.type !== 'ExportAllDeclaration' || types['exportKind'] !== 'type' || nameOf(child(types, 'source')) !== './contract.ts')
    report(types, "the first line must be: export type * from './contract.ts'");
  if (module.kind === 'library' || module.kind === 'data') checkValues(module, exports, report);
  else checkFactory(module, exports, report);
}

/** Libraries export functions and data modules export one object, each typed by the contract. */
function checkValues(module: Module, exports: readonly Node[], report: Report): void {
  const names = exports.flatMap((line) => children(line, 'specifiers').map((s) => ({ line, name: nameOf(child(s, 'exported')) })));
  if (exports.some((line) => line['exportKind'] === 'type' || !child(line, 'source') || !children(line, 'specifiers').length)) report(exports[0], "after the contract, use only: export { x } from './x.ts'");
  if (names.length === 0 || (module.kind === 'data' && names.length > 1)) report(exports[0], module.kind === 'data' ? 'a data module exports one object' : 'a library exports at least one function');
  for (const { line, name } of names) {
    const home = module.src.find((s) => s.path === `${module.folder}/src/${nameOf(child(line, 'source'))?.slice(2)}`);
    const value = home?.nodes.find((n) => n.type === 'VariableDeclarator' && nameOf(child(n, 'id')) === name);
    const type = typeName(child(child(value, 'id'), 'typeAnnotation'));
    if (!home || !type || !importedFrom(home, './contract.ts').includes(type)) report(line, `${name} must be a const with a type from the contract`);
    if (module.kind === 'library' && !/Function/.test(child(value, 'init')?.type ?? '')) report(line, `${name} must be a function, facts belong in a data module`);
  }
}

/** Libraries return values. Something with its own behaviour has state, and that is a system. */
function checkPure(source: Source, report: Report): void {
  for (const node of source.nodes) {
    const behaves = node.type === 'TSMethodSignature'
      || (node.type === 'TSPropertySignature' && flatten(child(node, 'typeAnnotation')).some((n) => n.type === 'TSFunctionType'))
      || (node.type === 'TSFunctionType' && flatten(child(node, 'returnType')).some((n) => n.type === 'TSFunctionType'));
    if (behaves) report(node, 'a library hands out values, not things with behaviour');
  }
}

/** Systems and the app export exactly one create function. */
function checkFactory(module: Module, exports: readonly Node[], report: Report): void {
  const [factory, ...extra] = exports;
  const names = children(factory, 'specifiers').map((s) => nameOf(child(s, 'exported')));
  const name = names[0];
  const file = nameOf(child(factory, 'source'));
  if (names.length !== 1 || !name || !/^create[A-Z]/.test(name) || !file) return report(factory, "the second line must be: export { createX } from './x.ts'");
  if (extra.length) return report(extra[0], 'only the contract and one create function may be exported');

  const home = module.src.find((s) => s.path === `${module.folder}/src/${file.slice(2)}`);
  const make = home?.nodes.find((n) => n.type === 'FunctionDeclaration' && nameOf(child(n, 'id')) === name);
  if (!home || !make) return report(factory, `${name} must be a function in ${file}`);
  const returns = typeName(child(make, 'returnType'));
  if (!returns || !importedFrom(home, './contract.ts').includes(returns)) report(factory, `${name} must return a type from the contract`);
  if (children(make, 'params').length > 1) report(factory, `${name} takes one deps object`);
}

export function contract(project: Project): Violation[] {
  const found: Violation[] = [];
  for (const module of project.modules) {
    for (const file of ['contract.ts', 'index.ts']) {
      const source = module.src.find((s) => s.path === `${module.folder}/src/${file}`);
      if (!source) { found.push({ rule: 'contract', where: module.folder, why: `src/${file} is missing` }); continue; }
      const report = (node: Node | undefined, why: string) => { found.push({ rule: 'contract', where: node ? source.at(node) : source.path, why }); };
      if (file === 'contract.ts') {
        checkContract(source, report);
        if (module.kind === 'library') checkPure(source, report);
        if (hasStep(module)) checkSpeed(source, (node, why) => { found.push({ rule: 'slow-contract', where: source.at(node), why }); });
      }
      else checkIndex(module, source, report);
    }
  }
  return found;
}

/** Used by the budget rule: does this module do work every frame? */
export const hasStep = (module: Module): boolean => module.src
  .filter((s) => s.path.endsWith('/src/contract.ts'))
  .some((s) => flatten(s.body).some((n) => n.type === 'TSMethodSignature' && nameOf(child(n, 'key')) === 'step'));
