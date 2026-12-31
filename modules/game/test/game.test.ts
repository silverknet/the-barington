import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '@barington/game';
import budget from '../budget.json' with { type: 'json' };

function fakeScreen() {
  const calls = { drawn: 0 };
  return { calls, ready: Promise.resolve(), backend: 'webgl' as const, aspect: 2, stats: { drawCalls: 3, triangles: 9 }, resize() {}, draw() { calls.drawn++; }, dispose() {} };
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
