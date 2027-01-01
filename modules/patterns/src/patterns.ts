import { chance } from '@barington/chance';
import type { DrawPattern, PatternRequest } from './contract.ts';

/** The height of the surface at u, v. Both run from 0 to 1 across the tile. */
type Surface = (u: number, v: number) => number;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Soft hills, with a set number across and down. They wrap around, so the tile has no seam. */
function hills(u: number, v: number, across: number, down: number, seed: number): number {
  const x = u * across, y = v * down;
  const left = Math.floor(x), top = Math.floor(y);
  const right = (left + 1) % across, bottom = (top + 1) % down;
  const sx = smooth(x - left), sy = smooth(y - top);
  const upper = chance(left % across, top % down, seed) * (1 - sx) + chance(right, top % down, seed) * sx;
  const lower = chance(left % across, bottom, seed) * (1 - sx) + chance(right, bottom, seed) * sx;
  return upper * (1 - sy) + lower * sy;
}

/** Hills on hills, each layer half as high and twice as fine. */
function layers(u: number, v: number, first: number, count: number, seed: number): number {
  let sum = 0, most = 0;
  for (let i = 0, height = 1, cells = first; i < count; i++, height /= 2, cells *= 2) {
    sum += hills(u, v, cells, cells, seed + i) * height;
    most += height;
  }
  return sum / most;
}

/** Long fine scratches with a few worn patches. */
const brushed: Surface = (u, v) => clamp(0.5 + (hills(u, v, 3, 48, 1) - 0.5) * 0.7 + (hills(u, v, 5, 24, 2) - 0.5) * 0.4 + (layers(u, v, 3, 3, 3) - 0.5) * 0.9);

/** Rows of interlocking rings, every second row shifted by half a ring. */
const rings: Surface = (u, v) => {
  const count = 4;
  let height = 0;
  const x = u * count, y = v * count;
  for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) {
    const shift = (row + count) % 2 ? 0.5 : 0;
    const column = Math.round(x - shift - 0.5) + shift + 0.5;
    const far = Math.hypot(x - column, (y - row - 0.5) * 0.85);
    height = Math.max(height, 1 - Math.abs(far - 0.42) / 0.2);
  }
  return clamp(height) ** 0.7;
};

/** Threads that go over and under each other. */
const weave: Surface = (u, v) => {
  const count = 8;
  const x = u * count, y = v * count;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const across = Math.sin((over ? y % 1 : x % 1) * Math.PI), along = Math.sin((over ? x % 1 : y % 1) * Math.PI);
  return clamp(across * (0.55 + 0.35 * along) + (hills(u, v, 16, 16, 7) - 0.5) * 0.3);
};

/** Cells with dark creases between them, like leather. */
const hide: Surface = (u, v) => {
  const count = 9;
  const x = u * count, y = v * count;
  let first = 9, second = 9;
  for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) for (let column = Math.floor(x) - 1; column <= Math.floor(x) + 1; column++) {
    const cx = (column + count) % count, cy = (row + count) % count;
    const far = Math.hypot(column + chance(cx, cy, 11) - x, row + chance(cx, cy, 12) - y);
    if (far < first) { second = first; first = far; } else if (far < second) second = far;
  }
  return clamp(Math.min(1, (second - first) * 2.6) * 0.75 + layers(u, v, 4, 3, 13) * 0.3);
};

/** Round, soft hills and hollows. */
const clouds: Surface = (u, v) => clamp((layers(u, v, 6, 2, 21) - 0.5) * 1.2 + 0.5);

/** Strokes of a wide brush that lie over each other, more or less in one direction. */
const strokes: Surface = (u, v) => {
  const count = 10;
  const x = u * count, y = v * count;
  let top = 0, tone = 0;
  for (let row = Math.floor(y) - 2; row <= Math.floor(y) + 2; row++) for (let column = Math.floor(x) - 2; column <= Math.floor(x) + 2; column++) {
    const cx = (column + count) % count, cy = (row + count) % count;
    const turn = (chance(cx, cy, 31) - 0.5) * 1.2, dx = x - column - chance(cx, cy, 32), dy = y - row - chance(cx, cy, 33);
    const along = dx * Math.cos(turn) + dy * Math.sin(turn), across = dy * Math.cos(turn) - dx * Math.sin(turn);
    // Rounded at the ends, and thinner paint towards the edges.
    const cover = (1 - Math.hypot(along / 1.2, across / 0.42) ** 3) * (0.35 + 0.65 * chance(cx, cy, 34));
    if (cover <= top) continue;
    top = cover;
    tone = chance(cx, cy, 35) * (0.86 + 0.14 * Math.sin(across * 42 + cx)) * Math.min(1, cover * 5);
  }
  return clamp(tone);
};

const plain: Surface = () => 0.5;

const surfaceOf = (kind: PatternRequest['kind']): Surface => {
  switch (kind) {
    case 'plain': return plain;
    case 'brushed': return brushed;
    case 'rings': return rings;
    case 'weave': return weave;
    case 'hide': return hide;
    case 'clouds': return clouds;
    case 'strokes': return strokes;
  }
};

export const drawPattern: DrawPattern = ({ kind, size }) => {
  const surface = surfaceOf(kind);
  const values = new Float32Array(size * size);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) values[i] = surface(x / size, y / size);
  return { size, values };
};
