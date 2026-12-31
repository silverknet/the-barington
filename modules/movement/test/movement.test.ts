import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMovement, type Movement } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

const where = (movement: Movement, unit: number) => [movement.positions.x[unit], movement.positions.z[unit]];

test('a unit walks towards its target at its own speed', () => {
  const movement = createMovement({ units: { end: 1, alive: [1] } });
  movement.place({ unit: 0, x: 0, z: 0, speed: 5 });
  movement.move({ unit: 0, x: 30, z: 40 });
  movement.step(1);
  assert.deepEqual(where(movement, 0), [3, 4]);
});

test('a unit stops exactly on its target', () => {
  const movement = createMovement({ units: { end: 1, alive: [1] } });
  movement.place({ unit: 0, x: 1, z: 1, speed: 5 });
  movement.move({ unit: 0, x: 2, z: 1 });
  for (let i = 0; i < 3; i++) movement.step(1);
  assert.deepEqual(where(movement, 0), [2, 1]);
});

test('a placed unit stands still, even if it was walking before', () => {
  const movement = createMovement({ units: { end: 1, alive: [1] } });
  movement.place({ unit: 0, x: 0, z: 0, speed: 5 });
  movement.move({ unit: 0, x: 30, z: 40 });
  movement.place({ unit: 0, x: 7, z: 8, speed: 5 });
  movement.step(1);
  assert.deepEqual(where(movement, 0), [7, 8]);
});

test('units do not affect each other', () => {
  const movement = createMovement({ units: { end: 2, alive: [1, 1] } });
  movement.place({ unit: 0, x: 1, z: 2, speed: 5 });
  movement.place({ unit: 1, x: 0, z: 0, speed: 1 });
  movement.move({ unit: 1, x: 0, z: 9 });
  movement.step(2);
  assert.deepEqual([where(movement, 0), where(movement, 1)], [[1, 2], [0, 2]]);
});

test('a unit that dies stops where it is, and the rest keep walking', () => {
  const alive = [1, 1];
  const movement = createMovement({ units: { end: 2, alive } });
  for (const unit of [0, 1]) {
    movement.place({ unit, x: unit, z: 0, speed: 1 });
    movement.move({ unit, x: unit, z: 9 });
  }
  movement.step(1);
  alive[0] = 0;
  movement.step(1);
  assert.deepEqual([where(movement, 0), where(movement, 1)], [[0, 1], [1, 2]]);
});

test('refuses commands for a unit that is not alive', () => {
  const movement = createMovement({ units: { end: 1, alive: [0] } });
  for (const unit of [0, 1, -1]) {
    assert.throws(() => movement.place({ unit, x: 0, z: 0, speed: 1 }), new RegExp(`unit ${unit} `));
    assert.throws(() => movement.move({ unit, x: 0, z: 0 }), new RegExp(`unit ${unit} `));
  }
});

test('hands out the same view every step, so reading it creates no garbage', () => {
  const movement = createMovement({ units: { end: 1, alive: [1] } });
  const { positions } = movement;
  const { x, z } = positions;
  movement.place({ unit: 0, x: 0, z: 0, speed: 1 });
  movement.step(1);
  assert.equal(movement.positions, positions);
  assert.equal(movement.positions.x, x);
  assert.equal(movement.positions.z, z);
});

test('a step stays within budget', () => {
  const movement = createMovement({ units: { end: budget.units, alive: new Uint8Array(budget.units).fill(1) } });
  for (let unit = 0; unit < budget.units; unit++) {
    movement.place({ unit, x: unit, z: 0, speed: 3 });
    movement.move({ unit, x: unit, z: 1e6 });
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
