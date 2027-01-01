import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPattern, type PatternRequest, type Tile } from '@barington/patterns';

const kinds: readonly PatternRequest['kind'][] = ['plain', 'brushed', 'rings', 'weave', 'hide', 'clouds', 'strokes'];
const at = ({ size, values }: Tile, x: number, y: number) => values[(y % size) * size + (x % size)] ?? NaN;

/** The biggest jump between neighbours, either across the edges of the tile or inside it. */
function biggestStep(tile: Tile, edge: boolean): number {
  let most = 0;
  for (let y = 0; y < tile.size; y++) for (let x = 0; x < tile.size; x++) {
    if ((x === tile.size - 1) === edge) most = Math.max(most, Math.abs(at(tile, x, y) - at(tile, x + 1, y)));
    if ((y === tile.size - 1) === edge) most = Math.max(most, Math.abs(at(tile, x, y) - at(tile, x, y + 1)));
  }
  return most;
}

/** How much the pattern changes on average from each column to the next, and from each row to the next. The last of each is the seam. */
function averageSteps(tile: Tile): readonly (readonly number[])[] {
  const along = Array.from({ length: tile.size }, (_, i) => i);
  const average = (step: (other: number) => number) => along.reduce((sum, other) => sum + step(other), 0) / tile.size;
  return [
    along.map((x) => average((y) => Math.abs(at(tile, x, y) - at(tile, x + 1, y)))),
    along.map((y) => average((x) => Math.abs(at(tile, x, y) - at(tile, x, y + 1)))),
  ];
}

for (const kind of kinds) {
  test(`${kind} fills the tile with values from 0 to 1`, () => {
    const { size, values } = drawPattern({ kind, size: 64 });
    assert.equal(size, 64);
    assert.equal(values.length, 64 * 64);
    assert.ok(Array.from(values).every((value) => value >= 0 && value <= 1));
  });

  test(`${kind} repeats without a seam`, () => {
    const tile = drawPattern({ kind, size: 64 });
    assert.ok(biggestStep(tile, true) <= biggestStep(tile, false) + 1e-6);
    // Hard edges inside a pattern can hide a seam from the line above, but not from this one.
    for (const steps of averageSteps(tile)) assert.ok((steps.at(-1) ?? NaN) <= Math.max(...steps.slice(0, -1)) + 1e-6, 'the seam stands out');
  });
}

test('plain is flat, and every other pattern has contrast', () => {
  for (const kind of kinds) {
    const values = Array.from(drawPattern({ kind, size: 64 }).values);
    const range = Math.max(...values) - Math.min(...values);
    assert.ok(kind === 'plain' ? range === 0 : range > 0.4, `${kind} ranges over ${range}`);
  }
});

test('every pattern looks different, and is the same each time', () => {
  const pictures = kinds.map((kind) => Array.from(drawPattern({ kind, size: 32 }).values).join());
  assert.equal(new Set(pictures).size, kinds.length);
  assert.deepEqual(pictures, kinds.map((kind) => Array.from(drawPattern({ kind, size: 32 }).values).join()));
});

test('every second row of rings is shifted by half a ring', () => {
  const tile = drawPattern({ kind: 'rings', size: 64 });
  // Four rows of four rings, so a row is 16 pixels high and a ring 16 pixels wide.
  const row = (y: number, shift: number) => Array.from({ length: 64 }, (_, x) => at(tile, x + shift, y));
  const difference = (a: readonly number[], b: readonly number[]) => a.reduce((sum, value, i) => sum + Math.abs(value - (b[i] ?? NaN)), 0) / a.length;
  assert.ok(difference(row(8, 0), row(24, 8)) < 0.01, 'the same after half a ring');
  assert.ok(difference(row(8, 0), row(24, 0)) > 0.1, 'not the same without the shift');
});
