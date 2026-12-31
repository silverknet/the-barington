import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { pendingApproval, recordApproval } from './approval.ts';
import { cheats, type Edit } from './cheats.ts';
import { checkCompile } from './compile.ts';
import { checkRules } from './rules.ts';

const HERE = import.meta.dirname;
const sandbox = mkdtempSync(join(tmpdir(), 'guard-'));
after(() => rmSync(sandbox, { recursive: true }));

/** A fresh copy of guard/clean with some files changed. */
function project(name: string, edits: Readonly<Record<string, Edit>> = {}): string {
  const root = join(sandbox, name.replace(/\W+/g, '-'));
  cpSync(join(HERE, 'clean'), root, { recursive: true });
  cpSync(join(HERE, '../tsconfig.base.json'), join(root, 'tsconfig.base.json'));
  for (const [path, edit] of Object.entries(edits)) {
    const file = join(root, path);
    if (edit === null) { rmSync(file); continue; }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof edit === 'string' ? edit : edit(readFileSync(file, 'utf8')));
  }
  mkdirSync(join(root, 'node_modules/@clean'), { recursive: true });
  for (const module of readdirSync(join(root, 'modules'))) symlinkSync(join(root, 'modules', module), join(root, 'node_modules/@clean', module));
  return root;
}

describe('honest code passes', () => {
  test('clean project', async () => {
    const root = project('clean');
    assert.deepEqual([...checkRules(root), ...await checkCompile(root)], []);
  });
});

describe('cheats are rejected', { concurrency: 8 }, () => {
  for (const cheat of cheats) {
    test(`${cheat.rule}: ${cheat.name}`, async () => {
      const root = project(cheat.name, cheat.files);
      const found = checkRules(root);
      if (cheat.rule === 'compile') found.push(...await checkCompile(root));
      assert.deepEqual([...new Set(found.map((v) => v.rule))], [cheat.rule], JSON.stringify(found));
    });
  }
});

describe('locked files need approval', () => {
  const locked = ['modules/store/src/contract.ts', 'modules/store/test/store.test.ts', 'modules/store/budget.json', 'modules/store/package.json', 'tsconfig.base.json'];

  test('nothing is pending right after approval', () => {
    const root = project('approved');
    recordApproval(root);
    assert.deepEqual(pendingApproval(root), []);
  });

  for (const path of locked) {
    test(`changing ${path}`, () => {
      const root = project(`changed ${path}`);
      recordApproval(root);
      writeFileSync(join(root, path), readFileSync(join(root, path), 'utf8') + '\n');
      assert.deepEqual(pendingApproval(root), [`changed ${path}`]);
    });
  }

  test('deleting a test and adding a contract', () => {
    const root = project('added and deleted');
    recordApproval(root);
    rmSync(join(root, 'modules/store/test/store.test.ts'));
    mkdirSync(join(root, 'modules/extra/src'), { recursive: true });
    writeFileSync(join(root, 'modules/extra/src/contract.ts'), '');
    assert.deepEqual(pendingApproval(root), ['added modules/extra/src/contract.ts', 'deleted modules/store/test/store.test.ts']);
  });

  test('changing the rules or settings for Claude', () => {
    const root = project('claude files');
    recordApproval(root);
    mkdirSync(join(root, '.claude/rules'), { recursive: true });
    writeFileSync(join(root, '.claude/rules/modules.md'), '');
    writeFileSync(join(root, '.claude/settings.json'), '{}');
    assert.deepEqual(pendingApproval(root), ['added .claude/rules/modules.md', 'added .claude/settings.json']);
  });

  test('ordinary code and personal settings need no approval', () => {
    const root = project('ordinary');
    recordApproval(root);
    writeFileSync(join(root, 'modules/store/src/store.ts'), '');
    mkdirSync(join(root, '.claude'));
    writeFileSync(join(root, '.claude/settings.local.json'), '{}');
    assert.deepEqual(pendingApproval(root), []);
  });

  test('approving without a person at the terminal is refused', () => {
    const root = project('no terminal');
    const run = spawnSync(process.execPath, [join(HERE, 'approve.ts'), root], { input: 'yes\n', encoding: 'utf8' });
    assert.match(run.stderr, /needs Martin at a terminal/);
    assert.equal(run.status, 1);
    assert.equal(existsSync(join(root, 'guard/approved.json')), false);
  });
});
