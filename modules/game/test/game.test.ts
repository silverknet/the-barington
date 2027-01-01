import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '@barington/game';
import type { Screen } from '@barington/screen';
import budget from '../budget.json' with { type: 'json' };

type Scene = Parameters<Screen['draw']>[0];

function fakeScreen() {
  const calls: { drawn: number; scene?: Scene } = { drawn: 0 };
  return { calls, ready: Promise.resolve(), backend: 'webgl' as const, aspect: 2, stats: { drawCalls: 3, triangles: 9 }, resize() {}, filter() {}, draw(scene: Scene) { calls.drawn++; calls.scene = scene; }, dispose() {} };
}

test('draws once per frame and reports the unit count', () => {
  const screen = fakeScreen();
  const texts: string[] = [];
  const game = createGame({ screen, write: (text) => { texts.push(text); }, unitCount: 50 });
  for (let i = 0; i <= 60; i++) game.frame(1000 + i * 16);
  assert.equal(screen.calls.drawn, 61);
  assert.match(texts.join(), /50 units/);
});

test('survives a long pause without trying to catch up forever', () => {
  const screen = fakeScreen();
  const game = createGame({ screen, write: () => {}, unitCount: 2000 });
  game.frame(0);
  const start = performance.now();
  game.frame(3_600_000);
  assert.ok(performance.now() - start < 100);
  assert.equal(screen.calls.drawn, 2);
});

test('a whole frame, without the graphics card, stays within budget', () => {
  const game = createGame({ screen: fakeScreen(), write: () => {}, unitCount: budget.units });
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    const start = performance.now();
    game.frame(i * (1000 / 60));
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.frameMs, `${median.toFixed(4)} ms, budget is ${budget.frameMs} ms`);
});

/** Where each unit is in the picture, as x and z. */
function placesIn(scene: Scene | undefined): string[] {
  const mesh = scene?.children.find((child) => 'instanceMatrix' in child);
  assert.ok(mesh && 'instanceMatrix' in mesh, 'the scene has units');
  const matrices = mesh.instanceMatrix;
  assert.ok(typeof matrices === 'object' && matrices && 'array' in matrices && matrices.array instanceof Float32Array);
  const { array } = matrices;
  return Array.from({ length: array.length / 16 }, (_, unit) => `${array[unit * 16 + 12]} ${array[unit * 16 + 14]}`);
}

test('every unit walks, and keeps walking after reaching the end of its route', () => {
  const screen = fakeScreen();
  const game = createGame({ screen, write: () => {}, unitCount: 50 });
  let now = 0;
  const placesAfter = (seconds: number) => {
    for (const end = now + seconds * 1000; now < end; now += 1000 / 60) game.frame(now);
    return placesIn(screen.calls.scene);
  };
  let before = placesAfter(0.1);
  for (const seconds of [0.5, 15, 0.5]) {
    const after = placesAfter(seconds);
    assert.deepEqual(after.flatMap((place, unit) => place === before[unit] ? [unit] : []), [], `these units stood still after ${now / 1000} seconds`);
    before = after;
  }
});
