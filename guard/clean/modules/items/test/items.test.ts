import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '@clean/items';

test('every item weighs something', () => {
  for (const item of Object.values(items)) assert.ok(item.weight > 0);
});
