import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUnits } from '@barington/units';

test('spawned units are alive and have different numbers', () => {
  const units = createUnits({ capacity: 3 });
  assert.deepEqual([units.spawn(), units.spawn()], [0, 1]);
  assert.equal(units.view.end, 2);
  assert.deepEqual(Array.from(units.view.alive), [1, 1, 0]);
});

test('removing a unit does not renumber the others', () => {
  const units = createUnits({ capacity: 3 });
  for (let i = 0; i < 3; i++) units.spawn();
  units.remove(1);
  assert.equal(units.view.end, 3);
  assert.deepEqual(Array.from(units.view.alive), [1, 0, 1]);
});

test('a freed number is used again before a new one', () => {
  const units = createUnits({ capacity: 3 });
  units.spawn();
  units.spawn();
  units.remove(0);
  assert.equal(units.spawn(), 0);
  assert.equal(units.spawn(), 2);
});

test('refuses more units than it has room for, until one is removed', () => {
  const units = createUnits({ capacity: 1 });
  units.spawn();
  assert.throws(() => units.spawn(), /capacity/);
  units.remove(0);
  assert.equal(units.spawn(), 0);
});

test('refuses to remove a unit that is not alive', () => {
  const units = createUnits({ capacity: 2 });
  units.spawn();
  units.remove(0);
  assert.throws(() => units.remove(0), /unit 0/);
  assert.throws(() => units.remove(1), /unit 1/);
  assert.throws(() => units.remove(-1), /unit -1/);
});

test('hands out the same view for its whole life', () => {
  const units = createUnits({ capacity: 1 });
  const { view } = units;
  const { alive } = view;
  units.spawn();
  assert.equal(units.view, view);
  assert.equal(units.view.alive, alive);
});
