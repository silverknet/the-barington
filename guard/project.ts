import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseSync } from 'oxc-parser';

export interface Violation {
  readonly rule: string;
  readonly where: string;
  readonly why: string;
}

/** A syntax tree node. Fields differ per type, so rules check before use. */
export interface Node {
  readonly type: string;
  readonly start: number;
  readonly [field: string]: unknown;
}

export interface Source {
  readonly path: string;
  readonly body: readonly Node[];
  readonly nodes: readonly Node[];
  readonly comments: readonly { readonly value: string; readonly start: number }[];
  at(node: { readonly start: number }): string;
}

/**
 * system: has state. library: pure functions. data: facts, one file per thing.
 * app: the only one that creates systems and connects them.
 */
export const KINDS = ['system', 'library', 'data', 'app'] as const;
export type Kind = (typeof KINDS)[number];

export interface Module {
  readonly folder: string;
  readonly name: string;
  /** Undefined when package.json names no valid kind. */
  readonly kind: Kind | undefined;
  readonly dependencies: readonly string[];
  readonly files: readonly string[];
  readonly src: readonly Source[];
  readonly tests: readonly Source[];
  json(file: string): Record<string, unknown>;
}

export interface Project {
  readonly root: string;
  readonly modules: readonly Module[];
}

export const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';

export const child = (node: Node | undefined, field: string): Node | undefined => {
  const value = node?.[field];
  return isNode(value) ? value : undefined;
};

export const children = (node: Node | undefined, field: string): Node[] => {
  const value = node?.[field];
  return Array.isArray(value) ? value.filter(isNode) : [];
};

/** The name of an identifier, or the value of a string literal. */
export const nameOf = (node: Node | undefined): string | undefined => {
  const value = node?.type === 'Literal' ? node['value'] : node?.['name'];
  return typeof value === 'string' ? value : undefined;
};

/** The node and everything below it. */
export function flatten(value: unknown, into: Node[] = []): Node[] {
  if (Array.isArray(value)) for (const item of value) flatten(item, into);
  else if (isNode(value)) {
    into.push(value);
    for (const field of Object.values(value)) if (typeof field === 'object') flatten(field, into);
  }
  return into;
}

/** Identifiers that refer to something, leaving out property names. */
export function references(source: Source): Node[] {
  const properties = new Set(source.nodes.flatMap((n) => {
    const key = n.type === 'MemberExpression' ? child(n, 'property') : child(n, 'key');
    return key && n['computed'] !== true && n['shorthand'] !== true ? [key.start] : [];
  }));
  return source.nodes.filter((n) => n.type === 'Identifier' && !properties.has(n.start));
}

/** Every file below a folder, as sorted relative paths. */
export function listFiles(root: string, folder = ''): string[] {
  const found: string[] = [];
  const full = join(root, folder);
  if (!existsSync(full)) return found;
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (['node_modules', '.git', '.DS_Store'].includes(entry.name)) continue;
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(root, path));
    else found.push(path);
  }
  return found.sort();
}

function readSource(root: string, path: string): Source {
  const text = readFileSync(join(root, path), 'utf8');
  const parsed = parseSync(path, text);
  const nodes = flatten(parsed.program);
  return {
    path,
    body: nodes[0] ? children(nodes[0], 'body') : [],
    nodes,
    comments: parsed.comments,
    at: ({ start }) => `${path}:${text.slice(0, start).split('\n').length}`,
  };
}

export function readProject(root: string): Project {
  const all = listFiles(root, 'modules');
  const folders = [...new Set(all.map((file) => file.split('/').slice(0, 2).join('/')))];
  const modules = folders.map((folder): Module => {
    const files = all.filter((file) => file.startsWith(folder + '/')).map((file) => file.slice(folder.length + 1));
    const read = (part: string) => files.filter((f) => f.startsWith(part) && f.endsWith('.ts')).map((f) => readSource(root, `${folder}/${f}`));
    const json = (file: string): Record<string, unknown> => files.includes(file) ? JSON.parse(readFileSync(join(root, folder, file), 'utf8')) : {};
    const pkg = json('package.json');
    return {
      folder,
      name: typeof pkg['name'] === 'string' ? pkg['name'] : basename(folder),
      kind: KINDS.find((kind) => kind === pkg['kind']),
      dependencies: Object.keys(pkg['dependencies'] ?? {}),
      files,
      src: read('src/'),
      tests: read('test/'),
      json,
    };
  });
  return { root, modules };
}
