import assert from 'node:assert/strict';
import { test } from 'node:test';
import { materials } from '@barington/materials';

test('every material can be drawn', () => {
  for (const [name, material] of Object.entries(materials)) {
    const { colour } = material;
    if (typeof colour === 'string') assert.match(colour, /^#[0-9a-f]{6}$/, name);
    else assert.ok(colour.lighter > -1 && colour.lighter < 1, `${name} would be black or white`);
    for (const share of [material.shine, material.grainDepth]) assert.ok(share >= 0 && share <= 1, name);
    assert.ok(material.grainSize > 0, name);
  }
});

test('no two materials with the same pattern look the same', () => {
  const looks = Object.values(materials).map((material) => JSON.stringify(material));
  assert.equal(new Set(looks).size, looks.length);
});

test('something shows which team a unit is on', () => {
  assert.ok(Object.values(materials).some(({ team }) => team));
});
