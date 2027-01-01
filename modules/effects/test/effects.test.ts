import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effects } from '@barington/effects';

test('every effect can be drawn', () => {
  for (const [name, { colour, glow, size, speed, spread, seconds, stain, grows }] of Object.entries(effects)) {
    assert.match(colour, /^#[0-9a-f]{6}$/, name);
    for (const share of [glow, spread]) assert.ok(share >= 0 && share <= 1, name);
    for (const value of [size, speed, seconds, grows]) assert.ok(value > 0, name);
    assert.ok(stain >= 0, name);
  }
});

test('blood leaves a mark, and sparks are gone before anyone looks', () => {
  const { blood, pool, sparks } = effects;
  assert.ok(blood.stain > 0 && pool.stain > blood.stain);
  assert.ok(sparks.stain === 0 && sparks.seconds < 1);
});

test('whatever leaves a mark stays in the air long enough to fall from the height of a person', () => {
  for (const [name, { stain, seconds }] of Object.entries(effects)) assert.ok(stain === 0 || seconds > 1, name);
});
