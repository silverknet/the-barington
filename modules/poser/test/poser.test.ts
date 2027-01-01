import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPoser } from '@barington/poser';
import budget from '../budget.json' with { type: 'json' };

/** A walk of 10 rows that flows into itself, and a blow of 11 rows that ends. Both take one second. */
const walk = { name: 'walk', start: 0, rows: 10, seconds: 1, repeats: true, lands: 0 };
const blow = { name: 'blow', start: 10, rows: 11, seconds: 1, repeats: false, lands: 0.5 };
const setUp = () => {
  const poser = createPoser({ clips: [walk, blow] });
  /** The place in the table of poses, between two rows. */
  const row = () => { const { from, to, mix } = poser.poses; return Number(((from[0] ?? NaN) + ((to[0] ?? NaN) - (from[0] ?? NaN)) * (mix[0] ?? NaN)).toFixed(3)); };
  return { poser, row };
};

test('begins with the first movement, at its usual pace', () => {
  const { poser, row } = setUp();
  assert.deepEqual([poser.movement, poser.moment, poser.pace, row()], ['walk', 0, 1, 0]);
  poser.step(0.25);
  assert.equal(row(), 2.5);
});

test('shows any moment of any movement, and stands still there', () => {
  const { poser, row } = setUp();
  poser.play({ movement: 'blow', moment: 0.55, pace: 0 });
  assert.equal(row(), 15.5);
  poser.step(3);
  assert.deepEqual([poser.movement, poser.moment, row()], ['blow', 0.55, 15.5]);
  poser.play({ moment: 1 });
  assert.equal(row(), 20);
});

test('changes only what it is told to', () => {
  const { poser } = setUp();
  poser.play({ movement: 'blow', moment: 0.5, pace: 0.25 });
  poser.play({ pace: 0.5 });
  assert.deepEqual([poser.movement, poser.moment, poser.pace], ['blow', 0.5, 0.5]);
  poser.play({ movement: 'dance' });
  assert.deepEqual([poser.movement, poser.moment], ['blow', 0.5]);
});

test('another movement begins at its beginning', () => {
  const { poser, row } = setUp();
  poser.step(0.4);
  poser.play({ movement: 'blow' });
  assert.deepEqual([poser.moment, row()], [0, 10]);
});

test('a slower pace takes longer', () => {
  const { poser } = setUp();
  poser.play({ pace: 0.25 });
  poser.step(1);
  assert.equal(poser.moment, 0.25);
});

test('a movement that flows into itself never jumps, and one that ends begins again', () => {
  const { poser, row } = setUp();
  poser.step(0.95);
  assert.deepEqual([poser.poses.from[0], poser.poses.to[0]], [9, 0]);
  poser.step(0.1);
  assert.equal(row(), 0.5);
  poser.play({ movement: 'blow', moment: 0.9 });
  poser.step(0.2);
  assert.equal(row(), 11);
});

test('goes on in the same movement and moment with another model', () => {
  const { poser, row } = setUp();
  poser.play({ movement: 'blow', moment: 0.5, pace: 0 });
  poser.use({ clips: [{ ...blow, start: 100, rows: 21 }, { ...walk, start: 130 }] });
  assert.deepEqual([poser.movement, poser.moment, poser.pace, row()], ['blow', 0.5, 0, 110]);
});

test('takes the first movement when the other model lacks this one', () => {
  const { poser, row } = setUp();
  poser.play({ movement: 'blow', moment: 0.5 });
  poser.use({ clips: [walk] });
  assert.deepEqual([poser.movement, poser.moment, row()], ['walk', 0, 0]);
});

test('says so when a model has no movements', () => {
  assert.throws(() => createPoser({ clips: [] }), /no movements/);
});

test('steps stay within budget', () => {
  const { poser } = setUp();
  const times = Array.from({ length: 50 }, () => {
    const start = performance.now();
    for (let i = 0; i < budget.steps; i++) poser.step(0.016);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  const median = times[25] ?? NaN;
  assert.ok(median < budget.ms, `${median.toFixed(3)} ms, budget is ${budget.ms} ms`);
});
