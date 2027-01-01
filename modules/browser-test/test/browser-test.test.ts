import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

const folder = `${import.meta.dirname}/..`;

test('returns what the page reports', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: 'report({ tag: canvas.tagName, list: [1, 2] })' }), { tag: 'CANVAS', list: [1, 2] });
});

test('runs code of the module itself', { timeout: 30_000 }, async () => {
  assert.equal(await reportOf({ folder, script: `const own = await fetch('/src/index.ts'); report(own.ok)` }), true);
});

test('fails on every error in the page, also when it reports something', { timeout: 30_000 }, async () => {
  for (const script of [`throw new Error('broken')`, `console.error('broken'); report(1)`]) await assert.rejects(reportOf({ folder, script }), /broken/);
});
