import { child, children, flatten, isNode, nameOf, type Node, type Project, type Violation } from '../project.ts';

const MIN_FUNCTION_SIZE = 25;

/** The structure of code without positions or chosen names, so renaming does not hide a copy. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (!isNode(value)) return value;
  if (value.type === 'Identifier') return 'name';
  return Object.entries(value).filter(([field]) => field !== 'start' && field !== 'end').map(([, field]) => shape(field));
}

/** What a piece of code knows, as text that is equal for copies. */
function knowledge(node: Node): string | undefined {
  if (/Function/.test(node.type) && flatten(child(node, 'body')).length >= MIN_FUNCTION_SIZE) return 'function ' + JSON.stringify(shape(child(node, 'body')));
  if (node.type === 'TSInterfaceDeclaration') {
    const members = children(child(node, 'body'), 'body');
    if (members.length > 1) return 'type ' + JSON.stringify(members.map((m) => [nameOf(child(m, 'key')), shape(m)]));
  }
  return undefined;
}

export function duplicates(project: Project): Violation[] {
  const found: Violation[] = [];
  const seen = new Map<string, { module: string; where: string }>();
  for (const module of project.modules) {
    for (const source of module.src) {
      const constants = source.body.map((n) => child(n, 'declaration') ?? n)
        .flatMap((n) => children(n, 'declarations'))
        .filter((d) => child(d, 'init')?.type === 'Literal');
      const facts = [
        ...source.nodes.map((node) => ({ node, key: knowledge(node) })),
        ...constants.map((node) => ({ node, key: `constant ${nameOf(child(node, 'id'))} ${String(child(node, 'init')?.['value'])}` })),
      ];
      for (const { node, key } of facts) {
        if (!key) continue;
        const first = seen.get(key);
        if (!first) seen.set(key, { module: module.name, where: source.at(node) });
        else if (first.module !== module.name) found.push({ rule: 'duplicate', where: source.at(node), why: `same ${key.split(' ')[0]} as ${first.where}` });
      }
    }
  }
  return found;
}
