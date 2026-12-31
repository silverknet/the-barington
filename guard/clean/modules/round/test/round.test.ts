import assert from 'node:assert/strict';
import { test } from 'node:test';
import { half } from '@clean/round';

test('halves a value', () => {
  assert.equal(half(3), 1.5);
});
