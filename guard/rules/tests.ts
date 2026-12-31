import { child, children, flatten, nameOf, type Project, type Violation } from '../project.ts';
import { hasStep } from './contract.ts';

const DISABLED = new Set(['skip', 'only', 'todo']);

export function tests(project: Project): Violation[] {
  const found: Violation[] = [];
  for (const module of project.modules) {
    let count = 0;
    let usesBudget = false;
    for (const source of module.tests) {
      const report = (node: { readonly start: number }, why: string) => found.push({ rule: 'test', where: source.at(node), why });
      for (const node of source.nodes) {
        if (node.type === 'ImportDeclaration' && nameOf(child(node, 'source')) === '../budget.json') usesBudget = true;
        if (node.type !== 'CallExpression') continue;
        const callee = child(node, 'callee');
        const method = nameOf(child(callee, 'property'));
        const args = children(node, 'arguments');
        if (method && DISABLED.has(method)) { count++; report(node, `.${method} turns tests off`); }
        if (!['test', 'it'].includes(nameOf(callee) ?? '')) continue;
        count++;
        for (const option of args.flatMap((a) => a.type === 'ObjectExpression' ? children(a, 'properties') : []))
          if (DISABLED.has(nameOf(child(option, 'key')) ?? '')) report(option, 'turns tests off');
        if (!flatten(args).some((n) => n.type === 'Identifier' && nameOf(n) === 'assert')) report(node, 'this test checks nothing');
      }
    }
    if (count === 0) found.push({ rule: 'test', where: module.folder, why: 'has no tests' });
    const hasBudget = module.files.includes('budget.json');
    if (hasStep(module) && !hasBudget) found.push({ rule: 'budget', where: module.folder, why: 'runs every step but has no budget.json' });
    if (hasBudget && !usesBudget) found.push({ rule: 'budget', where: module.folder, why: 'no test reads budget.json' });
  }
  return found;
}
