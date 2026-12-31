import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@clean/store';
import budget from '../budget.json' with { type: 'json' };

test('step stays within budget', () => {
  const store = createStore();
  store.add(1);
  const start = performance.now();
  store.step(1);
  assert.ok(performance.now() - start < budget.stepMs);
  assert.equal(store.view.values[0], 2);
});
