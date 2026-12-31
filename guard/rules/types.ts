import { child, nameOf, type Node, type Project, type Violation } from '../project.ts';

const WRITERS = new Set(['Object.assign', 'Object.defineProperty', 'Object.defineProperties', 'Object.setPrototypeOf']);

/** Why this node lets code ignore a type, if it does. */
function escape(node: Node): string | undefined {
  switch (node.type) {
    case 'TSAnyKeyword': return 'any turns type checking off';
    case 'TSAsExpression': return nameOf(child(child(node, 'typeAnnotation'), 'typeName')) === 'const' ? undefined : 'casts can break a contract';
    case 'TSTypeAssertion': return 'casts can break a contract';
    case 'TSNonNullExpression': return '! hides a missing value';
    case 'TSTypePredicate': return 'a type guard is an unchecked cast';
    case 'TSIndexSignature': return node['readonly'] === true ? undefined : 'a writable index type can write to read-only data';
    case 'TSMappedType': return node['readonly'] === '-' ? 'strips readonly' : undefined;
    case 'TSTypeReference': return nameOf(child(node, 'typeName')) === 'Record' ? 'Record can write to read-only data, use Map or an interface' : undefined;
    case 'MemberExpression': {
      const owner = nameOf(child(node, 'object'));
      const name = `${owner}.${nameOf(child(node, 'property'))}`;
      return owner === 'Reflect' || WRITERS.has(name) ? `${name} can write to read-only data` : undefined;
    }
    default: return node['definite'] === true ? '! hides a missing value' : undefined;
  }
}

export function types(project: Project): Violation[] {
  const found: Violation[] = [];
  for (const source of project.modules.flatMap((m) => [...m.src, ...m.tests])) {
    for (const node of source.nodes) {
      const why = escape(node);
      if (why) found.push({ rule: 'type-escape', where: source.at(node), why });
    }
    for (const comment of source.comments)
      if (/@ts-(ignore|expect-error|nocheck)/.test(comment.value)) found.push({ rule: 'type-escape', where: source.at(comment), why: 'silences the compiler' });
  }
  return found;
}
