import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '@clean/app';

test('the modules work together', () => {
  assert.equal(createApp().run(), 1.5);
});
