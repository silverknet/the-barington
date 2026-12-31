import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAnimator } from '@barington/animator';
import budget from '../budget.json' with { type: 'json' };

const NONE = 0, SWING = 1, STRUCK = 2, FALL = 3, THRUST = 4, BASH = 5, BLOCK = 6, TAUNT = 7;
const clip = (name: string, start: number, rows: number, repeats: boolean) => ({ name, start, rows, repeats, seconds: (repeats ? rows : rows - 1) / 30, lands: 0 });
const movements = {
  ready: clip('ready', 0, 90, true), walk: clip('walk', 90, 24, true), swing: clip('swing', 114, 31, false), struck: clip('struck', 145, 16, false), fall: clip('fall', 161, 46, false),
  run: clip('run', 207, 18, true), thrust: clip('thrust', 225, 28, false), bash: clip('bash', 253, 29, false), block: clip('block', 282, 25, false), taunt: clip('taunt', 307, 61, false),
};

function setUp(count = 1) {
  const alive = new Uint8Array(count).fill(1);
  const speed = new Float32Array(count), ahead = new Float32Array(count), action = new Uint8Array(count), begun = new Uint16Array(count);
  const zeros = new Float32Array(count);
  const animator = createAnimator({ units: { end: count, alive }, places: { x: zeros, z: zeros, facingX: zeros, facingZ: zeros, speed, ahead }, actions: { action, begun }, movements, walkSpeed: 1.5, runSpeed: 3 });
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) animator.step(1 / 60); };
  const begin = (unit: number, what: number) => { action[unit] = what; begun[unit] = (begun[unit] ?? 0) + 1; };
  const { from, to, mix } = animator.poses;
  /** The row it shows, somewhere between two. */
  const row = (unit = 0) => (from[unit] ?? NaN) + ((to[unit] ?? NaN) - (from[unit] ?? NaN)) * (mix[unit] ?? NaN);
  const inside = ({ start, rows }: { readonly start: number; readonly rows: number }, unit = 0) => [from[unit], to[unit]].every((value) => value !== undefined && value >= start && value < start + rows);
  return { alive, speed, ahead, animator, run, begin, row, inside, from, to, mix };
}

test('stands ready, and breathes', () => {
  const { run, row, inside } = setUp();
  run(0.5);
  const before = row();
  run(0.5);
  assert.ok(inside(movements.ready));
  assert.notEqual(row(), before);
});

test('walks when it moves, and the feet keep up with the ground', () => {
  const { speed, run, row, inside } = setUp();
  speed[0] = 1.5;
  run(1);
  assert.ok(inside(movements.walk));
  const start = row();
  run(0.8);
  assert.ok(Math.abs(row() - start) < 0.01, 'one round at normal speed');
  speed[0] = 2;
  run(0.6);
  assert.ok(Math.abs(row() - start) < 0.01, 'faster at a higher speed');
});

test('runs when it goes fast, and the feet keep up with the ground', () => {
  const { speed, ahead, run, row, inside } = setUp();
  speed[0] = ahead[0] = 3;
  run(1);
  assert.ok(inside(movements.run));
  const start = row();
  run(0.6);
  assert.ok(Math.abs(row() - start) < 0.01, 'one round at normal speed');
});

test('does not keep switching between running and walking', () => {
  const { speed, ahead, animator, run, inside, to } = setUp();
  speed[0] = ahead[0] = 3;
  run(1);
  let walked = false;
  for (let i = 0; i < 120; i++) { speed[0] = ahead[0] = i % 2 ? 2.1 : 2.5; animator.step(1 / 60); walked ||= (to[0] ?? NaN) < movements.run.start; }
  assert.equal(walked, false);
  speed[0] = ahead[0] = 1.7;
  run(1);
  assert.ok(inside(movements.walk));
  speed[0] = ahead[0] = 2.1;
  run(1);
  assert.ok(inside(movements.walk), 'a bit quicker is not running yet');
});

test('someone who is knocked back does not run backwards', () => {
  const { speed, ahead, run, inside } = setUp();
  speed[0] = 4;
  ahead[0] = -4;
  run(0.5);
  assert.equal(inside(movements.run), false);
});

test('every action has a movement of its own', () => {
  for (const [action, movement] of [[SWING, movements.swing], [STRUCK, movements.struck], [FALL, movements.fall], [THRUST, movements.thrust], [BASH, movements.bash], [BLOCK, movements.block], [TAUNT, movements.taunt]] as const) {
    const { speed, begin, run, inside } = setUp();
    speed[0] = 1;
    begin(0, action);
    run(0.3);
    assert.ok(inside(movement), movement.name);
  }
});

test('walks backwards when it steps back', () => {
  const { speed, ahead, run, row, inside } = setUp();
  speed[0] = 0.75;
  ahead[0] = -0.75;
  run(0.5);
  const start = row();
  run(0.2);
  assert.ok(inside(movements.walk));
  const moved = (row() - start + movements.walk.rows) % movements.walk.rows;
  assert.ok(Math.abs(moved - (movements.walk.rows - 3)) < 0.1, `moved ${moved} rows`);
});

test('the last row of a repeating movement flows into the first', () => {
  const { speed, animator, from, to } = setUp();
  speed[0] = 1.5;
  let wrapped = false;
  for (let i = 0; i < 200; i++) { animator.step(1 / 60); wrapped ||= from[0] === 113 && to[0] === 90; }
  assert.ok(wrapped);
});

test('swings from the start, in time, and then stands ready again', () => {
  const { begin, run, row, inside } = setUp();
  run(1);
  begin(0, SWING);
  run(0.5);
  assert.ok(Math.abs(row() - (114 + 15)) < 0.6, `shows row ${row()}`);
  run(1);
  assert.ok(inside(movements.ready));
});

test('the same swing again starts over', () => {
  const { begin, run, row } = setUp();
  begin(0, SWING);
  run(0.8);
  begin(0, SWING);
  run(0.3);
  assert.ok(Math.abs(row() - (114 + 9)) < 0.6, `shows row ${row()}`);
});

test('flows into a new movement instead of jumping', () => {
  const { begin, run, animator, from, to, mix } = setUp();
  run(1);
  const old = from[0];
  begin(0, STRUCK);
  animator.step(1 / 60);
  assert.equal(from[0], old);
  assert.ok((to[0] ?? NaN) >= movements.struck.start);
  assert.ok((mix[0] ?? NaN) > 0 && (mix[0] ?? NaN) < 0.3);
});

test('a unit that is pushed around does not keep switching between walking and standing', () => {
  const { speed, animator, run, inside, to } = setUp();
  speed[0] = 1;
  run(1);
  let stood = false;
  for (let i = 0; i < 120; i++) { speed[0] = i % 2 ? 0.3 : 0.5; animator.step(1 / 60); stood ||= (to[0] ?? NaN) < movements.walk.start; }
  assert.equal(stood, false);
  speed[0] = 0;
  run(1);
  assert.ok(inside(movements.ready));
  speed[0] = 0.3;
  run(1);
  assert.ok(inside(movements.ready), 'a small push does not make it walk');
});

test('one long frame does not make a unit get up again', () => {
  const { begin, animator, row } = setUp();
  begin(0, FALL);
  for (let i = 0; i < 40; i++) animator.step(0.4);
  assert.equal(row(), 161 + 45);
});

test('a fallen unit stays down', () => {
  const { begin, run, row } = setUp();
  begin(0, FALL);
  run(10);
  assert.equal(row(), 161 + 45);
});

test('units do not all move in step', () => {
  const { run, row } = setUp(10);
  run(1);
  assert.ok(new Set(Array.from({ length: 10 }, (_, unit) => Math.round(row(unit)))).size > 5);
});

test('a new unit with a used number stands up', () => {
  const { alive, begin, run, inside } = setUp();
  begin(0, FALL);
  run(5);
  alive[0] = 0;
  run(0.1);
  alive[0] = 1;
  begin(0, NONE);
  run(0.1);
  assert.ok(inside(movements.ready));
});

test('a frame stays within budget', () => {
  const { animator, speed, begin } = setUp(budget.units);
  for (let unit = 0; unit < budget.units; unit++) { speed[unit] = unit % 3; if (unit % 4 === 0) begin(unit, SWING); }
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    const start = performance.now();
    animator.step(1 / 60);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
