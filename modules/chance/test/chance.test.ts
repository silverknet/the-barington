import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance } from '@barington/chance';

const many = Array.from({ length: 5000 }, (_, i) => i);

test('is the same every time, and from 0 up to 1', () => {
  for (const i of many) {
    const value = chance(i, 3, 1);
    assert.equal(value, chance(i, 3, 1));
    assert.ok(value >= 0 && value < 1);
  }
});

test('spreads evenly', () => {
  const tenths = new Array<number>(10).fill(0);
  for (const i of many) { const tenth = Math.floor(chance(i, 0, 1) * 10); tenths[tenth] = (tenths[tenth] ?? 0) + 1; }
  assert.ok(tenths.every((count) => count > 400 && count < 600), tenths.join());
});

test('neighbours, moments and uses have nothing to do with each other', () => {
  const linked = (one: (i: number) => number, other: (i: number) => number) => many.reduce((sum, i) => sum + (one(i) - 0.5) * (other(i) - 0.5), 0) / many.length * 12;
  assert.ok(Math.abs(linked((i) => chance(i, 0, 1), (i) => chance(i + 1, 0, 1))) < 0.05);
  assert.ok(Math.abs(linked((i) => chance(i, 0, 1), (i) => chance(i, 1, 1))) < 0.05);
  assert.ok(Math.abs(linked((i) => chance(i, 0, 1), (i) => chance(i, 0, 2))) < 0.05);
});
