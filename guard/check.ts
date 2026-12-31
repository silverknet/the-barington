import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pendingApproval } from './approval.ts';
import { checkCompile } from './compile.ts';
import { checkRules } from './rules.ts';

const root = join(import.meta.dirname, '..');
const violations = [...checkRules(root), ...await checkCompile(root)];
for (const { rule, where, why } of violations) console.log(`✗ ${rule}  ${where}\n    ${why}`);
console.log(violations.length ? `${violations.length} rule violations` : '✓ rules');

const tests = spawnSync('npm', ['test', '--silent', '--', '--test-reporter=dot'], { cwd: root, encoding: 'utf8' });
console.log(tests.status === 0 ? '✓ tests' : `${tests.stdout}\n✗ tests`);

const pending = pendingApproval(root);
console.log(pending.length ? `✗ waiting for Martin's approval (npm run approve):\n    ${pending.join('\n    ')}` : '✓ approved');

process.exitCode = violations.length || tests.status !== 0 || pending.length ? 1 : 0;
