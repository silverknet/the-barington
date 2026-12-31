import { dirname, join } from 'node:path/posix';
import { child, children, nameOf, type Module, type Node, type Project, type Source, type Violation } from '../project.ts';

/** Every place a file names another file or package. Undefined means the name is computed. */
function targets(source: Source): { node: Node; target: string | undefined }[] {
  const found: { node: Node; target: string | undefined }[] = [];
  for (const node of source.nodes) {
    const from = child(node, 'source');
    if (node.type === 'ImportExpression') found.push({ node, target: nameOf(from?.type === 'Literal' ? from : undefined) });
    else if (/^(Import|Export)\w*Declaration$|^TSImportType$/.test(node.type) && from) found.push({ node, target: nameOf(from) });
    else if (node.type === 'TSExternalModuleReference') found.push({ node, target: nameOf(child(node, 'expression')) });
    else if (node.type === 'CallExpression' && nameOf(child(node, 'callee')) === 'require') found.push({ node, target: nameOf(children(node, 'arguments')[0]) });
  }
  return found;
}

const packageOf = (target: string) => target.split('/').slice(0, target.startsWith('@') ? 2 : 1).join('/');

export function imports(project: Project): Violation[] {
  const found: Violation[] = [];
  const own = new Set(project.modules.map((m) => m.name));

  const check = (module: Module, source: Source, isTest: boolean) => {
    for (const { node, target } of targets(source)) {
      const report = (rule: string, why: string) => found.push({ rule, where: source.at(node), why });
      if (target === undefined) report('boundary', 'import paths must be written out');
      else if (/^(\.|\/|\w+:\/)/.test(target)) {
        const home = isTest ? module.folder : `${module.folder}/src`;
        if (!join(dirname(source.path), target).startsWith(home + '/')) report('boundary', `${target} is outside this module, use its contract`);
      } else {
        const name = packageOf(target);
        if (own.has(name) && target !== name) report('boundary', `${target} skips the contract, import ${name}`);
        else if (isTest && (target.startsWith('node:') || name === module.name)) continue;
        else if (!module.dependencies.includes(name)) report('undeclared', `${name} is not a dependency in package.json`);
      }
    }
  };
  for (const module of project.modules) {
    for (const source of module.src) check(module, source, false);
    for (const source of module.tests) check(module, source, true);
  }

  const visit = (module: Module, path: readonly string[]): string[] | undefined => {
    if (path.includes(module.name)) return [...path, module.name];
    for (const next of project.modules) {
      const cycle = module.dependencies.includes(next.name) && visit(next, [...path, module.name]);
      if (cycle) return cycle;
    }
    return undefined;
  };
  for (const module of project.modules) {
    const cycle = visit(module, []);
    if (cycle) { found.push({ rule: 'cycle', where: module.folder, why: cycle.join(' → ') }); break; }
  }
  return found;
}
