import { child, children, nameOf, type Node, type Project, type Violation } from '../project.ts';

const GLOBALS = new Set(['globalThis', 'window', 'self', 'global', 'BroadcastChannel', 'CustomEvent']);

/** True when a value can never change after the file has loaded. */
function isFixed(node: Node | undefined): boolean {
  if (!node) return false;
  switch (node.type) {
    case 'Literal': return !('regex' in node && node['regex']);
    case 'Identifier': case 'ArrowFunctionExpression': case 'FunctionExpression': case 'MemberExpression': return true;
    case 'TemplateLiteral': return children(node, 'expressions').every(isFixed);
    case 'UnaryExpression': return isFixed(child(node, 'argument'));
    case 'BinaryExpression': return isFixed(child(node, 'left')) && isFixed(child(node, 'right'));
    case 'TSSatisfiesExpression': return isFixed(child(node, 'expression'));
    case 'TSAsExpression': return isFrozen(child(node, 'expression'));
    case 'CallExpression': {
      const callee = child(node, 'callee');
      const owner = nameOf(child(callee, 'object'));
      const args = children(node, 'arguments');
      if (owner === 'Object' && nameOf(child(callee, 'property')) === 'freeze') return args.every(isFrozen);
      return owner === 'Math' && args.every(isFixed);
    }
    default: return false;
  }
}

function isFrozen(node: Node | undefined): boolean {
  if (node?.type === 'ObjectExpression') return children(node, 'properties').every((p) => isFrozen(child(p, 'value')));
  if (node?.type === 'ArrayExpression') return children(node, 'elements').every(isFrozen);
  return isFixed(node);
}

export function state(project: Project): Violation[] {
  const found: Violation[] = [];
  for (const source of project.modules.flatMap((m) => m.src)) {
    const report = (rule: string, node: Node, why: string) => found.push({ rule, where: source.at(node), why });

    for (const outer of source.body) {
      const node = child(outer, 'declaration') ?? outer;
      if (node['declare'] === true && node.type === 'VariableDeclaration') report('global', node, 'claims a global exists');
      else if (node.type === 'VariableDeclaration') {
        const fixed = node['kind'] === 'const' && children(node, 'declarations').every((d) => isFixed(child(d, 'init')));
        if (!fixed) report('shared-state', node, 'state belongs inside the factory, not in the file');
      } else if (!/^(Import|Export|Function|Class|TS)/.test(node.type)) report('shared-state', node, 'code runs on import');
    }

    const properties = new Set(source.nodes.flatMap((n) => {
      const key = n.type === 'MemberExpression' ? child(n, 'property') : child(n, 'key');
      return key && n['computed'] !== true && n['shorthand'] !== true ? [key.start] : [];
    }));
    for (const node of source.nodes) {
      const name = nameOf(node);
      if (node.type === 'StaticBlock' || (node.type === 'PropertyDefinition' && node['static'] === true && !(node['readonly'] === true && isFixed(child(node, 'value')))))
        report('shared-state', node, 'state on a class is shared by everyone');
      if (node.type === 'Identifier' && name !== undefined && GLOBALS.has(name) && !properties.has(node.start)) report('global', node, `${name} is off limits`);
      if (node.type === 'TSModuleDeclaration') report('global', node, 'changes types outside this module');
    }
  }
  return found;
}
