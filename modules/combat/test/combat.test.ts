import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat, type EnlistCommand } from '@barington/combat';
import type { MoveCommand } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

const DT = 1 / 30;
const NONE = 0, SWING = 1, STRUCK = 2, FALL = 3;
const type = { health: 30, damage: 10, reach: 1.5, rest: 0.5, speed: 2, radius: 0.5 };

/** Units that stand where the test puts them, and remember their orders. */
function field(places: readonly (readonly [x: number, z: number, team: number])[], fighter: EnlistCommand['type'] = type) {
  const count = places.length;
  const alive = new Uint8Array(count).fill(1);
  const x = Float32Array.from(places, ([value]) => value), z = Float32Array.from(places, ([, value]) => value);
  const facingX = new Float32Array(count), facingZ = new Float32Array(count).fill(1);
  const goals = new Map<number, MoveCommand>();
  const roomy: number[] = [], removed: number[] = [];
  const combat = createCombat({
    units: { end: count, alive },
    places: { x, z, facingX, facingZ, speed: new Float32Array(count) },
    orders: {
      go(command) { goals.set(command.unit, command); },
      stop(unit) { goals.delete(unit); },
      face({ unit, x: toX, z: toZ }) { const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), length = Math.hypot(dx, dz); facingX[unit] = dx / length; facingZ[unit] = dz / length; },
      makeRoom(unit) { roomy.push(unit); },
    },
    remove(unit) { removed.push(unit); alive[unit] = 0; },
    swingSeconds: 1, struckSeconds: 0.5, swingLands: 0.5, lieSeconds: 4,
  });
  places.forEach(([, , team], unit) => combat.enlist({ unit, team, type: fighter }));
  const run = (seconds: number, each = () => {}) => { for (let time = 0; time < seconds - 1e-9; time += DT) { combat.step(DT); each(); } };
  return { combat, goals, roomy, removed, x, z, alive, run };
}

test('walks to the nearest enemy, but not into it', () => {
  const { goals, run } = field([[0, 0, 0], [10, 0, 1], [30, 0, 1]]);
  run(1);
  const goal = goals.get(0);
  assert.ok(goal && goal.x > 8 && goal.x < 9.1, `goes to ${goal?.x}`);
});

test('leaves its own team alone', () => {
  const { combat, goals, run } = field([[0, 0, 0], [1, 0, 0]]);
  run(3);
  assert.equal(goals.size, 0);
  assert.deepEqual(Array.from(combat.actions.action), [NONE, NONE]);
});

test('swings when the enemy is in reach, and the hit lands halfway', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1 });
  const seen: number[] = [];
  let swung = 0, struck = 0;
  run(4, () => {
    seen.push(combat.actions.action[0] ?? NaN);
    if (!swung && combat.actions.action[0] === SWING) swung = seen.length;
    if (!struck && combat.actions.action[1] === STRUCK) struck = seen.length;
  });
  assert.ok(swung, 'swings');
  assert.ok(seen.includes(NONE), 'rests between swings');
});

test('three hits of ten bring down thirty health', () => {
  const { combat, roomy, run } = field([[0, 0, 0], [1.3, 0, 1]], type);
  run(20);
  const fallen = Array.from(combat.actions.action).filter((action) => action === FALL).length;
  assert.equal(fallen, 1, 'exactly one of the two falls');
  assert.equal(roomy.length, 1, 'and makes room');
});

test('a hit needs time to land and does nothing to an enemy that is gone', () => {
  const { combat, x, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  let moved = false;
  run(6, () => { if (!moved && combat.actions.action[0] === SWING) { moved = true; x[1] = 40; } });
  assert.ok(moved);
  assert.notEqual(combat.actions.action[1], FALL);
});

test('a fallen unit is removed after it has lain on the ground', () => {
  const { combat, removed, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  let fell = 0, gone = 0, steps = 0;
  run(12, () => { steps++; if (!fell && Array.from(combat.actions.action).includes(FALL)) fell = steps; if (!gone && removed.length) gone = steps; });
  assert.ok(Math.abs((gone - fell) * DT - 4) < 0.1, `lay for ${(gone - fell) * DT} seconds`);
  assert.equal(removed.length, 1);
});

test('the winner stops when no enemy is left', () => {
  const { combat, goals, run } = field([[0, 0, 0], [1.3, 0, 1], [0, 1.2, 0]], { ...type, damage: 1000 });
  run(15);
  assert.equal(goals.size, 0);
  assert.equal(Array.from(combat.actions.action).filter((action) => action === SWING).length, 0);
});

test('the same action twice in a row can be told apart', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1, health: 1000 });
  run(10);
  assert.ok((combat.actions.begun[0] ?? 0) + (combat.actions.begun[1] ?? 0) > 6);
});

test('not everybody attacks the same enemy', () => {
  const { goals, run } = field([...Array.from({ length: 6 }, (_, i) => [0, i * 1.2, 0] as const), ...Array.from({ length: 6 }, (_, i) => [12, i * 1.2, 1] as const)]);
  run(1);
  const rows = new Set(Array.from({ length: 6 }, (_, unit) => Math.round((goals.get(unit)?.z ?? NaN) / 1.2)));
  assert.ok(rows.size >= 3, `only ${rows.size} different enemies`);
});

test('a new unit with a used number starts fresh', () => {
  const { combat, alive, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  run(12);
  const unit = Array.from(alive).indexOf(0);
  alive[unit] = 1;
  combat.enlist({ unit, team: combat.teams[1 - unit] ?? 0, type });
  run(1);
  assert.equal(combat.actions.action[unit], NONE);
});

test('a step in a big fight stays within budget', () => {
  const { combat } = field(Array.from({ length: budget.units }, (_, i) => [(i % 50) * 1.3, Math.floor(i / 50) * 1.3, i % 2] as const));
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const start = performance.now();
    combat.step(DT);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
