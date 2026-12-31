import { child, children, flatten, nameOf, type Module, type Node, type Project, type Source, type Violation } from '../project.ts';

const WRITABLE = /^(Array|Map|Set|WeakMap|WeakSet|(Big)?(Int|Uint|Float)\d+(Clamped)?Array|ArrayBuffer|DataView)$/;

const importedFrom = (source: Source, file: string) => source.body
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

/** index.ts is always the same two lines: the contract, and one create function. */
function checkIndex(module: Module, source: Source, report: (node: Node | undefined, why: string) => void): void {
  const [types, factory, ...extra] = source.body;
  if (types?.type !== 'ExportAllDeclaration' || types['exportKind'] !== 'type' || nameOf(child(types, 'source')) !== './contract.ts')
    report(types, "the first line must be: export type * from './contract.ts'");
  const names = children(factory, 'specifiers').map((s) => nameOf(child(s, 'exported')));
  const name = names[0];
  const file = nameOf(child(factory, 'source'));
  if (names.length !== 1 || !name || !/^create[A-Z]/.test(name) || !file) return report(factory, "the second line must be: export { createX } from './x.ts'");
  if (extra.length) return report(extra[0], 'only the contract and one create function may be exported');

  const home = module.src.find((s) => s.path === `${module.folder}/src/${file.slice(2)}`);
  const make = home?.nodes.find((n) => n.type === 'FunctionDeclaration' && nameOf(child(n, 'id')) === name);
  if (!home || !make) return report(factory, `${name} must be a function in ${file}`);
  const returns = nameOf(child(child(child(make, 'returnType'), 'typeAnnotation'), 'typeName'));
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
