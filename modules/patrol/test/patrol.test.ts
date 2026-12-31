import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MoveCommand } from '@barington/movement';
import { createPatrol } from '@barington/patrol';
import budget from '../budget.json' with { type: 'json' };

test('sends a unit to the end of its route, then back, then out again', () => {
  const x = [0];
  const moves: MoveCommand[] = [];
  const patrol = createPatrol({ units: { end: 1, alive: [1] }, positions: { x, z: [0] }, move: (command) => { moves.push(command); } });
  patrol.assign({ unit: 0, fromX: 0, fromZ: 0, toX: 5, toZ: 0 });
  assert.deepEqual(moves, [{ unit: 0, x: 5, z: 0 }]);
  patrol.step(1);
  assert.equal(moves.length, 1, 'no new order while walking');
  x[0] = 5;
  patrol.step(1);
  assert.deepEqual(moves[1], { unit: 0, x: 0, z: 0 });
  x[0] = 0;
  patrol.step(1);
  assert.deepEqual(moves[2], { unit: 0, x: 5, z: 0 });
});

test('leaves units without a route alone', () => {
  const moves: MoveCommand[] = [];
  const patrol = createPatrol({ units: { end: 1, alive: [1] }, positions: { x: [0], z: [0] }, move: (command) => { moves.push(command); } });
  patrol.step(1);
  assert.deepEqual(moves, []);
});

test('forgets the route of a unit that died, even if its number is used again', () => {
  const alive = [1];
  const x = [0];
  const moves: MoveCommand[] = [];
  const patrol = createPatrol({ units: { end: 1, alive }, positions: { x, z: [0] }, move: (command) => { moves.push(command); } });
  patrol.assign({ unit: 0, fromX: 0, fromZ: 0, toX: 5, toZ: 0 });
  alive[0] = 0;
  patrol.step(1);
  alive[0] = 1;
  x[0] = 5;
  patrol.step(1);
  assert.equal(moves.length, 1);
});

test('refuses a route for a unit that is not alive', () => {
  const patrol = createPatrol({ units: { end: 1, alive: [0] }, positions: { x: [0], z: [0] }, move: () => {} });
  assert.throws(() => patrol.assign({ unit: 0, fromX: 0, fromZ: 0, toX: 5, toZ: 0 }), /unit 0 /);
});

test('a step stays within budget', () => {
  const zeros = new Float32Array(budget.units);
  const patrol = createPatrol({ units: { end: budget.units, alive: new Uint8Array(budget.units).fill(1) }, positions: { x: zeros, z: zeros }, move: () => {} });
  for (let unit = 0; unit < budget.units; unit++) patrol.assign({ unit, fromX: 9, fromZ: 9, toX: 5, toZ: 5 });
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    const start = performance.now();
    patrol.step(1 / 60);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
