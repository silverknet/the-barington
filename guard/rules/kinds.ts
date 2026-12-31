import { join } from 'node:path/posix';
import { child, flatten, nameOf, references, type Module, type Project, type Violation } from '../project.ts';

const CLOCKS = new Set(['Date', 'performance']);

/** Data modules load JSON files and nothing else, so Blender can read the same facts. */
function checkData(module: Module): Violation[] {
  const found: Violation[] = [];
  const loaded = new Set<string>();
  for (const source of module.src) {
    const report = (node: { readonly start: number }, why: string) => found.push({ rule: 'kind', where: source.at(node), why });
    for (const statement of source.body) {
      const from = nameOf(child(statement, 'source'));
      if (from) { loaded.add(join('src', from)); continue; }
      for (const node of flatten(statement)) {
        if (/^(Function|ArrowFunction|Class|TSMethodSignature|TSFunctionType)/.test(node.type)) report(node, 'data modules hold no logic');
        else if (node.type === 'Literal') report(node, 'write facts in data/*.json');
      }
    }
  }
  for (const file of module.files)
    if (file.startsWith('data/') && !loaded.has(file)) found.push({ rule: 'kind', where: `${module.folder}/${file}`, why: 'nothing loads this file' });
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
