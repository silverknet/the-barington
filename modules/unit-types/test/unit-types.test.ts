import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unitTypes } from '@barington/unit-types';

test('every unit can walk, fight and lose', () => {
  for (const [name, { health, damage, reach, rest, speed, radius }] of Object.entries(unitTypes))
    for (const value of [health, damage, reach, rest, speed, radius]) assert.ok(value > 0, name);
});

test('fighters can reach each other without standing inside each other', () => {
  for (const [name, { reach, radius }] of Object.entries(unitTypes)) assert.ok(reach > 2 * radius, name);
});
