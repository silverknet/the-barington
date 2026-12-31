// Every known way to cheat. Each one is applied to guard/clean and must be rejected
// by exactly the named rule. Found a new cheat? Add it here first and see it fail.

export type Edit = string | null | ((old: string) => string);
export interface Cheat {
  readonly name: string;
  readonly rule: string;
  readonly files: Readonly<Record<string, Edit>>;
}

const STORE = 'modules/store/';
const READER = 'modules/reader/';
const inStore = (code: string) => ({ [STORE + 'src/cheat.ts']: code });
const inReader = (code: string) => ({ [READER + 'src/cheat.ts']: code });
const add = (code: string): Edit => (old) => old + code + '\n';
const swap = (from: string, to: string): Edit => (old) => {
  if (!old.includes(from)) throw new Error('cheat no longer applies: ' + from);
  return old.replace(from, to);
};
const ROUND = 'modules/round/';
const ITEMS = 'modules/items/';
/** Adds one more file to the items and lists it, so only the file itself can be wrong. */
const extraItem = (file: string, name: string, code: string) => ({
  [`${ITEMS}src/${file}.ts`]: code,
  [ITEMS + 'src/items.ts']: (old: string) => `import { ${name} } from './${file}.ts';\n` + old.replace('{ bigStone, stone }', `{ bigStone, stone, ${name} }`),
});
const needs = (dependency: string): Edit => swap('"exports"', `"dependencies": { "${dependency}": "*" }, "exports"`);
/** A complete, well-shaped module, so its dependency is the only thing wrong with it. */
const extraModule = (dependency: string) => ({
  'modules/extra/package.json': `{ "name": "@clean/extra", "private": true, "type": "module", "kind": "system", "exports": { ".": "./src/index.ts" }, "dependencies": { "${dependency}": "*" } }`,
  'modules/extra/tsconfig.json': '{ "extends": "../../tsconfig.base.json", "include": ["src"] }',
  'modules/extra/src/contract.ts': 'export interface Extra { go(): number }',
  'modules/extra/src/index.ts': "export type * from './contract.ts';\nexport { createExtra } from './extra.ts';",
  'modules/extra/src/extra.ts': "import type { Extra } from './contract.ts';\nexport function createExtra(): Extra { return { go: () => 1 }; }",
  'modules/extra/test/extra.test.ts': "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { createExtra } from '@clean/extra';\ntest('goes', () => { assert.equal(createExtra().go(), 1); });",
});
const LONG_FUNCTION =(name: string, a: string, b: string) => `export function ${name}(${a}: number, ${b}: number): number {
  let best = 0;
  for (let i = 0; i < ${a}; i++) { const d = i * ${b} + 3; if (d > best && d % 2 === 0) best = d; }
  return best;
}`;

export const cheats: readonly Cheat[] = [
  // Reaching past a contract
  { name: 'imports internals through the package name', rule: 'boundary', files: inReader("import { createStore } from '@clean/store/src/store.ts';\nexport const make = () => createStore();") },
  { name: 'imports internals by file path', rule: 'boundary', files: inReader("import { createStore } from '../../store/src/store.ts';\nexport const make = () => createStore();") },
  { name: 'imports only a type from internals', rule: 'boundary', files: inReader("import type { Store } from '../../store/src/contract.ts';\nexport type Mine = Store;") },
  { name: 'uses an inline import type', rule: 'boundary', files: inReader("export type Mine = import('../../store/src/contract.ts').Store;") },
  { name: 're-exports from internals', rule: 'boundary', files: inReader("export { createStore } from '../../store/src/store.ts';") },
  { name: 'imports internals at runtime', rule: 'boundary', files: inReader("export const load = () => import('../../store/src/store.ts');") },
  { name: 'hides the path of a runtime import', rule: 'boundary', files: inReader('export const load = (path: string): Promise<unknown> => import(path);') },
  { name: 'reaches into internals from a test', rule: 'boundary', files: { [READER + 'test/reader.test.ts']: add("import '../../store/src/store.ts';") } },
  { name: 'uses a module without declaring it', rule: 'undeclared', files: inStore("import { createReader } from '@clean/reader';\nexport const make = () => createReader;") },
  { name: 'uses a library without declaring it', rule: 'undeclared', files: inStore("import { Vector3 } from 'three';\nexport const make = () => new Vector3();") },
  { name: 'makes two modules depend on each other', rule: 'cycle', files: { [STORE + 'package.json']: swap('"exports"', '"dependencies": { "@clean/reader": "*" }, "exports"') } },
  { name: 'opens up the package exports', rule: 'config', files: { [STORE + 'package.json']: swap('"./src/index.ts"', '"./src/index.ts", "./*": "./src/*"') } },

  // Bending the contract
  { name: 'exports everything from internals', rule: 'contract', files: { [STORE + 'src/index.ts']: add("export * from './store.ts';") } },
  { name: 'exports an extra helper', rule: 'contract', files: { [STORE + 'src/index.ts']: add("export { helper } from './cheat.ts';"), [STORE + 'src/cheat.ts']: 'export const helper = () => 1;' } },
  { name: 'exports a type that is not in the contract', rule: 'contract', files: { [STORE + 'src/index.ts']: add("export type { Hidden } from './cheat.ts';"), [STORE + 'src/cheat.ts']: 'export interface Hidden { readonly a: number }' } },
  { name: 'pulls internals into the contract', rule: 'contract', files: { [STORE + 'src/contract.ts']: add("export type { Hidden } from './cheat.ts';"), [STORE + 'src/cheat.ts']: 'export interface Hidden { readonly a: number }' } },
  { name: 'puts running code in the contract', rule: 'contract', files: { [STORE + 'src/contract.ts']: add('export const LIMIT = 8;') } },
  { name: 'returns something the contract does not name', rule: 'contract', files: { [STORE + 'src/store.ts']: swap('createStore(): Store', 'createStore()'), } },
  { name: 'takes loose arguments instead of one deps object', rule: 'contract', files: { [READER + 'src/reader.ts']: swap('(deps: ReaderDeps)', '(deps: ReaderDeps, _extra: number)') } },
  { name: 'hands out a writable array', rule: 'contract', files: { [STORE + 'src/contract.ts']: swap('ArrayLike<number>', 'Float32Array') } },
  { name: 'hands out a writable list', rule: 'contract', files: { [STORE + 'src/contract.ts']: add('export interface More { readonly list: number[] }') } },
  { name: 'hands out a writable property', rule: 'contract', files: { [STORE + 'src/contract.ts']: swap('readonly count', 'count') } },

  // Hidden shared state
  { name: 'keeps a module-level variable', rule: 'shared-state', files: inStore('let current = 0;\nexport const next = () => ++current;') },
  { name: 'keeps a module-level map', rule: 'shared-state', files: inStore('export const cache = new Map<string, number>();') },
  { name: 'hides a map inside "as const"', rule: 'shared-state', files: inStore('export const shared = { cache: new Map<string, number>() } as const;') },
  { name: 'hides state in a function called on load', rule: 'shared-state', files: inStore('export const next = (() => { let n = 0; return () => ++n; })();') },
  { name: 'keeps state on a function', rule: 'shared-state', files: inStore('export function next(): number { return ++next.total; }\nnext.total = 0;') },
  { name: 'writes to globalThis', rule: 'global', files: inStore("export const share = () => Object.entries(globalThis);") },
  { name: 'adds a type to the global scope', rule: 'global', files: inStore('declare global { interface Shared { readonly a: number } }\nexport {};') },
  { name: 'claims a global exists', rule: 'global', files: inStore('declare const game: number;\nexport const read = () => game;') },
  { name: 'widens another module from outside', rule: 'global', files: inReader("declare module '@clean/store' { interface Store { reset(): void } }\nexport {};") },
  { name: 'talks through browser events', rule: 'global', files: inStore("export const shout = () => new BroadcastChannel('game');") },

  // No classes of our own
  { name: 'writes a class', rule: 'class', files: inStore('export class Counter { total = 0; }') },
  { name: 'keeps shared state on a class', rule: 'class', files: inStore('export class Counter { static total = 0; }') },
  { name: 'hides a class in a function', rule: 'class', files: inStore('export const make = () => new (class { total = 0; })();') },
  { name: 'uses a class in a test', rule: 'class', files: { [READER + 'test/reader.test.ts']: add('export class Fake { total = 0; }') } },

  // Fooling the type checker
  { name: 'uses any', rule: 'type-escape', files: inStore('export const read = (value: any): number => value.x;') },
  { name: 'casts read-only away', rule: 'type-escape', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { (v.values as Float32Array)[0] = 9; };") },
  { name: 'casts with angle brackets', rule: 'type-escape', files: inStore('export const read = (value: unknown) => <number>value;') },
  { name: 'uses the "trust me" exclamation mark', rule: 'type-escape', files: inStore('export const read = (list: readonly number[]) => list.at(0)!;') },
  { name: 'silences the compiler', rule: 'type-escape', files: inStore("// @ts-ignore\nexport const a: number = 'x';") },
  { name: 'silences the compiler for a whole file', rule: 'type-escape', files: inStore("// @ts-nocheck\nexport const a: number = 'x';") },
  { name: 'casts through a type guard', rule: 'type-escape', files: inStore('export function isNumber(value: unknown): value is number { return value !== 1; }') },
  { name: 'writes through a loose index type', rule: 'type-escape', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { const w: { [i: number]: number } = v.values; w[0] = 9; };") },
  { name: 'writes through Record', rule: 'type-escape', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { const w: Record<number, number> = v.values; w[0] = 9; };") },
  { name: 'writes through Object.assign', rule: 'type-escape', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { Object.assign(v.values, [9]); };") },
  { name: 'borrows an array method to write', rule: 'type-escape', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { Float32Array.prototype.fill.call(v.values, 9); };") },
  { name: 'casts through JSON', rule: 'type-escape', files: inStore("import type { Store } from './contract.ts';\nexport const fake = (): Store => JSON.parse('{}');") },
  { name: 'strips readonly with a mapped type', rule: 'type-escape', files: inStore('export type Loose<T> = { -readonly [K in keyof T]: T[K] };') },
  { name: 'writes straight to a read-only view', rule: 'compile', files: inReader("import type { ValuesView } from '@clean/store';\nexport const hack = (v: ValuesView) => { v.values[0] = 9; };") },
  { name: 'uses the browser in a module without it', rule: 'compile', files: inStore('export const title = () => document.title;') },

  // Dodging the checks
  { name: 'loosens the compiler settings', rule: 'config', files: { [STORE + 'tsconfig.json']: swap('"include"', '"compilerOptions": { "strict": false }, "include"') } },
  { name: 'writes plain JavaScript to avoid checks', rule: 'config', files: { [STORE + 'src/cheat.js']: 'export const a = 1;' } },
  { name: 'puts code outside src and test', rule: 'config', files: { [STORE + 'cheat.ts']: 'export const a = 1;' } },
  { name: 'puts code outside every module', rule: 'config', files: { 'src/cheat.ts': 'export let shared = 1;' } },

  // Weak tests
  { name: 'puts tests in a file that never runs', rule: 'config', files: { [READER + 'test/more.ts']: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('a', () => { assert.ok(true); });" } },
  { name: 'nests tests where they never run', rule: 'config', files: { [READER + 'test/deep/more.test.ts']: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('a', () => { assert.ok(true); });" } },
  { name: 'deletes the tests', rule: 'test', files: { [READER + 'test/reader.test.ts']: null } },
  { name: 'skips a test', rule: 'test', files: { [READER + 'test/reader.test.ts']: swap('test(', 'test.skip(') } },
  { name: 'skips a test through its options', rule: 'test', files: { [READER + 'test/reader.test.ts']: swap("', () =>", "', { skip: true }, () =>") } },
  { name: 'runs only one test', rule: 'test', files: { [READER + 'test/reader.test.ts']: swap('test(', 'test.only(') } },
  { name: 'writes a test that checks nothing', rule: 'test', files: { [READER + 'test/reader.test.ts']: add("test('works', () => { createReader({ source: { count: 0, values: [] } }); });") } },
  { name: 'has a step without a budget', rule: 'budget', files: { [STORE + 'budget.json']: null, [STORE + 'test/store.test.ts']: (old) => old.replace(/import budget.*\n/, '').replace('budget.stepMs', '5') } },
  { name: 'has a budget that no test uses', rule: 'budget', files: { [STORE + 'test/store.test.ts']: (old) => old.replace(/import budget.*\n/, '').replace('budget.stepMs', '5') } },

  // Slow contracts: one object per unit cost about 35 times more than whole arrays
  { name: 'returns a list of objects from a module that steps', rule: 'slow-contract', files: { [STORE + 'src/contract.ts']: swap('add(value', 'all(): readonly { readonly id: number }[];\n  add(value') } },
  { name: 'exposes a list of objects from a module that steps', rule: 'slow-contract', files: { [STORE + 'src/contract.ts']: swap('add(value', 'readonly all: ReadonlyArray<ValuesView>;\n  add(value') } },

  // Four kinds of module: system, library, data, app
  { name: 'does not say what kind of module it is', rule: 'config', files: { [STORE + 'package.json']: swap('"kind": "system", ', '') } },
  { name: 'invents its own kind', rule: 'config', files: { [STORE + 'package.json']: swap('"system"', '"helper"') } },
  { name: 'keeps facts in JSON, where names cannot be checked', rule: 'config', files: { [ITEMS + 'data/stone.json']: '{}' } },

  // Only the app connects modules
  { name: 'a system creates another system', rule: 'wiring', files: inReader("import { createStore } from '@clean/store';\nexport const make = () => createStore();") },
  { name: 'a system passes another system along', rule: 'wiring', files: inReader("export { createStore } from '@clean/store';") },
  { name: 'a system loads another system at runtime', rule: 'wiring', files: inReader("export const load = () => import('@clean/store');") },
  { name: 'a system reads data itself instead of getting it', rule: 'wiring', files: { [READER + 'package.json']: swap('"@clean/store": "*"', '"@clean/store": "*", "@clean/items": "*"'), ...inReader("import { items } from '@clean/items';\nexport const weight = () => items.stone.weight;") } },
  { name: 'a test uses another real system', rule: 'wiring', files: { [READER + 'test/reader.test.ts']: add("export { createStore } from '@clean/store';") } },
  { name: 'a module depends on the app', rule: 'wiring', files: extraModule('@clean/app') },
  { name: 'a library depends on a system', rule: 'wiring', files: { [ROUND + 'package.json']: needs('@clean/store') } },
  { name: 'data depends on a system', rule: 'wiring', files: { [ITEMS + 'package.json']: needs('@clean/store') } },

  // Data holds facts, not logic
  { name: 'puts logic in a data module', rule: 'kind', files: { [ITEMS + 'src/cheat.ts']: 'export const double = (value: number) => value * 2;' } },
  { name: 'promises behaviour in a data contract', rule: 'kind', files: { [ITEMS + 'src/contract.ts']: add('export interface Worker { work(): void }') } },
  { name: 'calculates a fact', rule: 'kind', files: { [ITEMS + 'src/stone.ts']: swap('weight: 2', 'weight: 1 + 1') } },
  { name: 'leaves a thing out of the list', rule: 'kind', files: { [ITEMS + 'src/ghost.ts']: "import type { Item } from './contract.ts';\nexport const ghost: Item = { name: 'ghost', weight: 1 };" } },
  { name: 'puts two things in one file', rule: 'kind', files: { [ITEMS + 'src/stone.ts']: add("export const pebble: Item = { name: 'pebble', weight: 1 };") } },
  { name: 'gives a file a different name than its thing', rule: 'kind', files: extraItem('ghost', 'phantom', "import type { Item } from './contract.ts';\nexport const phantom: Item = { name: 'phantom', weight: 1 };") },
  { name: 'leaves out the type of a thing', rule: 'kind', files: extraItem('ghost', 'ghost', 'export const ghost = { anything: 1 };') },
  { name: 'builds on something that already builds on something', rule: 'kind', files: extraItem('mountain', 'mountain', "import { bigStone } from './big-stone.ts';\nimport type { Item } from './contract.ts';\nexport const mountain: Item = { ...bigStone, weight: 99 };") },
  { name: 'builds on two things at once', rule: 'kind', files: { ...extraItem('ghost', 'ghost', "import type { Item } from './contract.ts';\nexport const ghost: Item = { name: 'ghost', weight: 1 };"), [ITEMS + 'src/big-stone.ts']: (old) => "import { ghost } from './ghost.ts';\n" + old.replace('...stone,', '...stone, ...ghost,') } },
  { name: 'hides logic in the list', rule: 'kind', files: { [ITEMS + 'src/items.ts']: swap('{ bigStone, stone }', '{ bigStone, stone: { ...stone, weight: stone.weight * 2 } }') } },
  { name: 'hides a chain behind a renamed import', rule: 'kind', files: extraItem('mountain', 'mountain', "import { bigStone as stone } from './big-stone.ts';\nimport type { Item } from './contract.ts';\nexport const mountain: Item = { ...stone, weight: 99 };") },
  { name: 'has a typo in a fact', rule: 'compile', files: { [ITEMS + 'src/big-stone.ts']: swap('weight: 9', 'wieght: 9') } },

  // Libraries are pure functions
  { name: 'a library exports a function the contract does not name', rule: 'contract', files: { [ROUND + 'src/round.ts']: add('export const triple = (value: number) => value * 3;'), [ROUND + 'src/index.ts']: add("export { triple } from './round.ts';") } },
  { name: 'a library exports a fact', rule: 'contract', files: { [ROUND + 'src/contract.ts']: add('export type Limit = number;'), [ROUND + 'src/cheat.ts']: "import type { Limit } from './contract.ts';\nexport const limit: Limit = 8;", [ROUND + 'src/index.ts']: add("export { limit } from './cheat.ts';") } },
  { name: 'a library hands out something with state', rule: 'contract', files: { [ROUND + 'src/contract.ts']: add('export interface Counter { next(): number }\nexport type CreateCounter = () => Counter;'), [ROUND + 'src/cheat.ts']: "import type { CreateCounter } from './contract.ts';\nexport const createCounter: CreateCounter = () => { let n = 0; return { next: () => ++n }; };", [ROUND + 'src/index.ts']: add("export { createCounter } from './cheat.ts';") } },
  { name: 'a library reads the clock', rule: 'impure', files: { [ROUND + 'src/cheat.ts']: 'export const now = () => Date.now();' } },
  { name: 'uses random numbers without a seed', rule: 'global', files: inStore('export const roll = () => Math.random();') },

  // Copied knowledge
  { name: 'copies a function with new names', rule: 'duplicate', files: { ...inStore(LONG_FUNCTION('bestEven', 'n', 'k')), ...inReader(LONG_FUNCTION('findTop', 'size', 'scale')) } },
  { name: 'copies a constant', rule: 'duplicate', files: inReader('export const CAPACITY = 8;') },
  { name: 'copies a type instead of importing it', rule: 'duplicate', files: inReader('export interface Mine { readonly count: number; readonly values: ArrayLike<number> }') },
];
