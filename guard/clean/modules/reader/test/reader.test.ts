import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReader } from '@clean/reader';

test('adds up the values', () => {
  assert.equal(createReader({ source: { count: 2, values: [1, 2] } }).total(), 3);
});
