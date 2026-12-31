import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, type Violation } from './project.ts';

const TSC = join(import.meta.dirname, '../node_modules/typescript/bin/tsc');

function compile(root: string, config: string): Promise<Violation[]> {
  return new Promise((resolve) => {
    execFile(process.execPath, [TSC, '--pretty', 'false', '-p', config], { cwd: root }, (error, output) => {
      if (!error) return resolve([]);
      const lines = output.split('\n').filter((line) => line.includes('error TS'));
      resolve((lines.length ? lines : [String(error)]).map((line) => {
        const [where = config, ...why] = line.split(': ');
        return { rule: 'compile', where, why: why.join(': ') };
      }));
    });
  });
}

/** Compiles every module on its own, so it only sees what it is allowed to see. */
export async function checkCompile(root: string): Promise<Violation[]> {
  const configs = listFiles(root, 'modules').filter((file) => /^modules\/[^/]+\/tsconfig\.json$/.test(file));
  if (existsSync(join(root, 'tsconfig.json'))) configs.push('tsconfig.json');
  return (await Promise.all(configs.map((config) => compile(root, config)))).flat();
}
