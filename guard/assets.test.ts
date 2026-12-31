import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MODELS, STAMPS, stampOf } from './recipe.ts';

test('every model in the game is built from its current recipe', () => {
  const stamps: unknown = JSON.parse(readFileSync(STAMPS, 'utf8'));
  assert.deepEqual(stamps, Object.fromEntries(MODELS.map((model) => [model, stampOf(model)])), 'a recipe changed, run: npm run assets');
});
