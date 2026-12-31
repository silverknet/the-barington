import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat, type EnlistCommand } from '@barington/combat';
import type { MoveCommand } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

const DT = 1 / 30;
const NONE = 0, SWING = 1, STRUCK = 2, FALL = 3;
const type = { health: 30, damage: 10, reach: 1.5, rest: 0.5, speed: 2, radius: 0.5 };

/** Units that stand where the test puts them, and remember their orders. */
function field(places: readonly (readonly [x: number, z: number, team: number])[], fighter: EnlistCommand['type'] = type, turns = true, walks = false) {
  const count = places.length;
  const alive = new Uint8Array(count).fill(1);
  const x = Float32Array.from(places, ([value]) => value), z = Float32Array.from(places, ([, value]) => value);
  const facingX = new Float32Array(count), facingZ = new Float32Array(count).fill(1);
  const goals = new Map<number, MoveCommand>();
  const roomy: number[] = [], removed: number[] = [], faced: number[] = [], spaces: number[] = [];
  const combat = createCombat({
    units: { end: count, alive },
    places: { x, z, facingX, facingZ, speed: new Float32Array(count), ahead: new Float32Array(count) },
    orders: {
      go(command) { goals.set(command.unit, command); },
      stop(unit) { goals.delete(unit); },
      face({ unit, x: toX, z: toZ }) { faced.push(unit); if (!turns) return; const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), length = Math.hypot(dx, dz); facingX[unit] = dx / length; facingZ[unit] = dz / length; },
      keepSpace({ unit, space }) { spaces[unit] = space; },
      makeRoom(unit) { roomy.push(unit); },
    },
    remove(unit) { removed.push(unit); alive[unit] = 0; },
    swingSeconds: 1, struckSeconds: 0.5, swingLands: 0.5, lieSeconds: 4,
  });
  places.forEach(([, , team], unit) => combat.enlist({ unit, team, type: fighter }));
  /** Walks straight to where it was sent, through everybody. */
  const walk = () => {
    for (const { unit, x: toX, z: toZ } of goals.values()) {
      const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), share = Math.min(1, (fighter.speed * DT) / (Math.hypot(dx, dz) + 1e-9));
      x[unit] = (x[unit] ?? 0) + dx * share;
      z[unit] = (z[unit] ?? 0) + dz * share;
    }
  };
  const run = (seconds: number, each = () => {}) => { for (let time = 0; time < seconds - 1e-9; time += DT) { combat.step(DT); if (walks) walk(); each(); } };
  const apart = (a: number, b: number) => Math.hypot((x[a] ?? NaN) - (x[b] ?? NaN), (z[a] ?? NaN) - (z[b] ?? NaN));
  return { combat, goals, roomy, removed, faced, spaces, x, z, alive, run, apart };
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
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  let steps = 0, swung = 0, fell = 0;
  run(4, () => {
    steps++;
    const actions = Array.from(combat.actions.action);
    if (!swung && actions.includes(SWING)) swung = steps;
    if (!fell && actions.includes(FALL)) fell = steps;
  });
  assert.ok(swung, 'swings');
  assert.ok(Math.abs((fell - swung) * DT - 0.5) < 0.05, `lands after ${(fell - swung) * DT} seconds`);
});

test('rests between two swings', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 0 });
  const rests: number[] = [];
  let swings = false, since = 0;
  run(20, () => {
    const swinging = combat.actions.action[0] === SWING;
    if (swinging && !swings && since > 0) rests.push(since * DT);
    since = swinging ? 0 : since + 1;
    swings = swinging;
  });
  assert.ok(rests.length > 5, `${rests.length} rests`);
  assert.ok(rests.slice(1).every((rest) => rest > 0.2 && rest < 1.5), `rests for ${rests.map((rest) => rest.toFixed(2)).join()} seconds`);
});

test('a hit shows on an enemy that is doing nothing else', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1 });
  combat.enlist({ unit: 1, team: 1, type: { ...type, rest: 100 } });
  let struck = false;
  run(10, () => { struck ||= Array.from(combat.actions.action).includes(STRUCK); });
  assert.ok(struck);
});

test('looks at its enemy before it swings', () => {
  const { combat, faced, run } = field([[0, 0, 0], [1.3, 0, 1]], type, false);
  run(3, () => assert.deepEqual(Array.from(combat.actions.action), [NONE, NONE], 'does not swing at the air'));
  assert.deepEqual([...new Set(faced)].sort(), [0, 1]);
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
  const { combat, goals, run } = field([[0, 0, 0], [1.3, 0, 1], [0, 1.2, 0]], { ...type, damage: 1000 }, true, true);
  run(25);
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

test('some go for an enemy further away when the nearest has enough attackers', () => {
  const { goals, run } = field([...Array.from({ length: 6 }, (_, i) => [0, i * 0.1, 0] as const), [12, 0, 1], [12, -4, 1]]);
  run(1);
  const near = Array.from({ length: 6 }, (_, unit) => goals.get(unit)?.z ?? NaN).filter((z) => z > -2).length;
  assert.ok(near >= 2 && near <= 4, `${near} of 6 go for the nearest`);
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

/** One enemy that nobody can bring down, in the middle of a ring. */
const besieged = (attackers: number) => field([[0, 0, 1], ...Array.from({ length: attackers }, (_, i) => [Math.cos(i * 2.4) * 8, Math.sin(i * 2.4) * 8, 0] as const)], { ...type, damage: 0 }, true, true);

test('a few fight, the others wait at a distance and watch', () => {
  const { goals, spaces, run, apart, x, z } = besieged(16);
  run(10);
  let most = 0;
  const waiting = new Set(Array.from({ length: 16 }, (_, i) => i + 1));
  run(6, () => {
    let close = 0;
    for (let unit = 1; unit <= 16; unit++) if (apart(0, unit) <= type.reach) { close++; waiting.delete(unit); }
    most = Math.max(most, close);
  });
  assert.ok(most >= 2 && most <= 5, `${most} at once`);
  assert.ok(waiting.size >= 5, `${waiting.size} never went in`);
  const distances = [...waiting].map((unit) => apart(0, unit));
  assert.ok(distances.every((distance) => distance > 1.9 && distance < 6), `waits at ${distances.map((one) => one.toFixed(1)).join()}`);
  assert.ok(new Set(distances.map((distance) => distance.toFixed(1))).size > 3, 'each at a distance of its own');
  assert.ok([...waiting].filter((unit) => !goals.has(unit)).every((unit) => (spaces[unit] ?? 0) > 0.4), 'with space around them');
  const before = [...waiting].map((unit) => [x[unit], z[unit]]);
  run(0.5);
  const moved = [...waiting].filter((unit, i) => x[unit] !== before[i]?.[0] || z[unit] !== before[i]?.[1]);
  assert.ok(moved.length <= waiting.size / 2, 'most of them stand still');
});

test('when a fighter is gone, someone else steps in', () => {
  const { alive, run, apart } = besieged(8);
  run(10);
  const close = () => [1, 2, 3, 4, 5, 6, 7, 8].filter((unit) => alive[unit] === 1 && apart(0, unit) <= type.reach);
  for (let round = 0; round < 4; round++) { for (const unit of close()) alive[unit] = 0; run(4); }
  let anyone = false;
  run(4, () => { anyone ||= close().length > 0; });
  assert.ok(anyone || Array.from(alive).filter(Boolean).length === 1);
});

test('fighters do not stand rooted to the spot', () => {
  const { run, x, z } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 0 }, true, true);
  const spots = new Set<string>();
  run(30, () => spots.add(`${Math.round((x[0] ?? NaN) * 4)},${Math.round((z[0] ?? NaN) * 4)}`));
  assert.ok(spots.size > 4, `${spots.size} different spots`);
});

test('no two duels go the same way', () => {
  const duels = 12;
  const { combat, run } = field(Array.from({ length: duels * 2 }, (_, i) => [Math.floor(i / 2) * 100 + (i % 2) * 1.3, 0, i % 2] as const), { ...type, health: 60 }, true, true);
  const ends = new Map<number, number>();
  let steps = 0;
  run(60, () => { steps++; Array.from(combat.actions.action).forEach((action, unit) => { const duel = unit >> 1; if (action === FALL && !ends.has(duel)) ends.set(duel, steps); }); });
  assert.equal(ends.size, duels, 'every duel ends');
  assert.ok(new Set([...ends.values()].map((end) => Math.round(end * DT))).size > 5, `end after ${[...ends.values()].map((end) => (end * DT).toFixed(0)).join()} seconds`);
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
