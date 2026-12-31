import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMovement } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

test('a unit walks towards its target at its own speed', () => {
  const movement = createMovement({ capacity: 1 });
  const unit = movement.spawn(0, 0, 5);
  movement.move({ unit, x: 30, z: 40 });
  movement.step(1);
  assert.deepEqual([movement.units.x[unit], movement.units.z[unit]], [3, 4]);
});

test('a unit stops exactly on its target', () => {
  const movement = createMovement({ capacity: 1 });
  const unit = movement.spawn(1, 1, 5);
  movement.move({ unit, x: 2, z: 1 });
  for (let i = 0; i < 3; i++) movement.step(1);
  assert.deepEqual([movement.units.x[unit], movement.units.z[unit]], [2, 1]);
});

test('a new unit stands still', () => {
  const movement = createMovement({ capacity: 1 });
  const unit = movement.spawn(7, 8, 5);
  movement.step(1);
  assert.deepEqual([movement.units.x[unit], movement.units.z[unit]], [7, 8]);
});

test('units do not affect each other', () => {
  const movement = createMovement({ capacity: 2 });
  const still = movement.spawn(1, 2, 5);
  const walker = movement.spawn(0, 0, 1);
  movement.move({ unit: walker, x: 0, z: 9 });
  movement.step(2);
  assert.equal(movement.units.count, 2);
  assert.deepEqual([movement.units.x[still], movement.units.z[still]], [1, 2]);
  assert.deepEqual([movement.units.x[walker], movement.units.z[walker]], [0, 2]);
});

test('refuses more units than it has room for', () => {
  const movement = createMovement({ capacity: 1 });
  movement.spawn(0, 0, 1);
  assert.throws(() => movement.spawn(0, 0, 1), /capacity/);
});

test('refuses to move a unit that does not exist', () => {
  const movement = createMovement({ capacity: 2 });
  movement.spawn(0, 0, 1);
  assert.throws(() => movement.move({ unit: 1, x: 0, z: 0 }), /unit/);
});

test('hands out the same view every step, so reading it creates no garbage', () => {
  const movement = createMovement({ capacity: 1 });
  const { units } = movement;
  const { x, z } = units;
  movement.spawn(0, 0, 1);
  movement.step(1);
  assert.equal(movement.units, units);
  assert.equal(movement.units.x, x);
  assert.equal(movement.units.z, z);
});

test('a step stays within budget', () => {
  const movement = createMovement({ capacity: budget.units });
  for (let i = 0; i < budget.units; i++) {
    const unit = movement.spawn(i, 0, 3);
    movement.move({ unit, x: i, z: 1e6 });
  }
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    const start = performance.now();
    movement.step(1 / 60);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[300] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms for ${budget.units} units, budget is ${budget.stepMs} ms`);
});
