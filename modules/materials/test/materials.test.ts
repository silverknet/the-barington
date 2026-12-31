import assert from 'node:assert/strict';
import { test } from 'node:test';
import { materials } from '@barington/materials';

test('every material can be drawn', () => {
  for (const [name, material] of Object.entries(materials)) {
    assert.match(material.colour, /^#[0-9a-f]{6}$/, name);
    for (const share of [material.shine, material.grainDepth]) assert.ok(share >= 0 && share <= 1, name);
    assert.ok(material.grainSize > 0, name);
  }
});

test('something shows which team a unit is on', () => {
  assert.ok(Object.values(materials).some(({ team }) => team));
});
