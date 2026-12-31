import { basename } from 'node:path';
import { KINDS, listFiles, type Project, type Violation } from '../project.ts';

const ALLOWED_FILE = /^(package\.json|tsconfig\.json|budget\.json|src\/[\w/.-]+(?<!\.d)\.ts|test\/[\w-]+\.test\.ts)$/;
const DATA_FILE = /^data\/[\w-]+\.json$/;
/** Folders that may hold code. */
const CODE = /^(modules|guard)\//;
/** The only choice a module has: whether it may use the browser. */
const TSCONFIGS = [undefined, { lib: ['es2024', 'dom'] }].map((compilerOptions) =>
  JSON.stringify({ extends: '../../tsconfig.base.json', ...(compilerOptions && { compilerOptions }), include: ['src'] }));

export function config(project: Project): Violation[] {
  const found: Violation[] = listFiles(project.root)
    .filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !CODE.test(file))
    .map((where) => ({ rule: 'config', where, why: 'code belongs in a module' }));
  for (const module of project.modules) {
    const report = (file: string, why: string) => found.push({ rule: 'config', where: `${module.folder}/${file}`, why });
    for (const file of module.files) {
      const allowed = ALLOWED_FILE.test(file) || (module.kind === 'data' && DATA_FILE.test(file));
      if (!allowed) report(file, 'modules hold only src/*.ts and test/*.test.ts, and data modules also data/*.json');
    }
    if (!module.kind) report('package.json', `"kind" must be one of: ${KINDS.join(', ')}`);
    if (!module.name.endsWith('/' + basename(module.folder))) report('package.json', 'the package must be named after its folder');
    if (JSON.stringify(module.json('package.json')['exports']) !== '{".":"./src/index.ts"}') report('package.json', 'exports must be only src/index.ts');
    if (!TSCONFIGS.includes(JSON.stringify(module.json('tsconfig.json')))) report('tsconfig.json', 'only the shared settings are allowed, plus "dom"');
  }
  return found;
}
