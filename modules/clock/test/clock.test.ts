import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClock } from '@barington/clock';

/** Draws at a steady rate and counts the steps. */
function run(framesPerSecond: number, seconds: number, stepSeconds = 1 / 30) {
  const clock = createClock({ stepSeconds });
  let steps = 0;
  for (let frame = 0; frame <= framesPerSecond * seconds; frame++) {
    clock.tick(5000 + (frame * 1000) / framesPerSecond);
    steps += clock.steps;
  }
  return steps;
}

test('the same number of steps at any frame rate', () => {
  for (const rate of [24, 60, 75, 144, 240]) {
    const steps = run(rate, 10);
    assert.ok(Math.abs(steps - 300) <= 1, `${steps} steps at ${rate} frames per second`);
  }
});

test('the first frame has nothing to catch up with', () => {
  const clock = createClock({ stepSeconds: 0.1 });
  clock.tick(123_456);
  assert.deepEqual([clock.steps, clock.between, clock.seconds, clock.frameMs], [0, 0, 0, 0]);
});

test('says how far the game is on its way to the next step', () => {
  const clock = createClock({ stepSeconds: 0.04 });
  clock.tick(0);
  clock.tick(30);
  assert.equal(clock.steps, 0);
  assert.ok(Math.abs(clock.between - 0.75) < 1e-9);
  clock.tick(50);
  assert.equal(clock.steps, 1);
  assert.ok(Math.abs(clock.between - 0.25) < 1e-9);
});

test('a long pause is mostly skipped, but reported as it was', () => {
  const clock = createClock({ stepSeconds: 0.02 });
  clock.tick(0);
  clock.tick(3_600_000);
  assert.ok(clock.steps >= 1 && clock.steps <= 10, `${clock.steps} steps`);
  assert.ok(clock.seconds > 0 && clock.seconds <= 0.2, `${clock.seconds} seconds`);
  assert.equal(clock.frameMs, 3_600_000);
});

test('time that goes backwards does nothing', () => {
  const clock = createClock({ stepSeconds: 0.02 });
  clock.tick(1000);
  clock.tick(900);
  assert.deepEqual([clock.steps, clock.seconds], [0, 0]);
});
