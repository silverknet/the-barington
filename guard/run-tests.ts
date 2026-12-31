import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Runs every test. Budget tests come last and one at a time, because a speed measured while other tests run is wrong.
 * Options for node's test runner can be added: npm test -- --test-reporter=dot
 */
const root = join(import.meta.dirname, '..');
const BUDGETS = 'within budget$';
const timed = readdirSync(join(root, 'modules')).filter((name) => existsSync(join(root, 'modules', name, 'budget.json'))).map((name) => `modules/${name}/test/*.test.ts`);

const run = (...args: readonly string[]) => spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...args], { cwd: root, stdio: 'inherit' }).status === 0;
const rest = run(`--test-skip-pattern=${BUDGETS}`, 'guard/*.test.ts', 'modules/*/test/*.test.ts');
const budgets = run(`--test-name-pattern=${BUDGETS}`, '--test-concurrency=1', ...timed);
process.exitCode = rest && budgets ? 0 : 1;
