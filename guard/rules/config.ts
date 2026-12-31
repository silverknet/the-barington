import { basename } from 'node:path';
import type { Project, Violation } from '../project.ts';

const ALLOWED_FILE = /^(package\.json|tsconfig\.json|budget\.json|(src|test)\/[\w/.-]+(?<!\.d)\.ts)$/;
/** The only choice a module has: whether it may use the browser. */
const TSCONFIGS = [undefined, { lib: ['es2024', 'dom'] }].map((compilerOptions) =>
  JSON.stringify({ extends: '../../tsconfig.base.json', ...(compilerOptions && { compilerOptions }), include: ['src'] }));

export function config(project: Project): Violation[] {
  const found: Violation[] = [];
  for (const module of project.modules) {
    const report = (file: string, why: string) => found.push({ rule: 'config', where: `${module.folder}/${file}`, why });
    for (const file of module.files) if (!ALLOWED_FILE.test(file)) report(file, 'modules hold only .ts files in src and test');
    if (!module.name.endsWith('/' + basename(module.folder))) report('package.json', 'the package must be named after its folder');
    if (JSON.stringify(module.json('package.json')['exports']) !== '{".":"./src/index.ts"}') report('package.json', 'exports must be only src/index.ts');
    if (!TSCONFIGS.includes(JSON.stringify(module.json('tsconfig.json')))) report('tsconfig.json', 'only the shared settings are allowed, plus "dom"');
  }
  return found;
}
