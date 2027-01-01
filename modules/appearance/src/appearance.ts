import { differenceOf, lightOf, toScreen, write, type Rgb } from '@barington/colour';
import { grade } from '@barington/grading';
import type { AppearanceOf, Circumstances, PaintFor } from './contract.ts';

/** Steps of the search for a paint. It usually needs two. */
const MOST_STEPS = 40;
/** Good enough: less than half of the smallest step of a screen. */
const CLOSE = 0.002;
/** How far apart two paints are to see what a change does, and how careful the first step is. */
const NUDGE = 0.004;
const CAREFUL = 1e-3;
/** Beyond this, no step helps any more. */
const STUCK = 1e6;

/** The light that a matte surface facing up sends on, when it swallows nothing. */
function lightOn({ light: { sun, sunStrength, above, ambientStrength }, sun: squarely }: Circumstances): Rgb {
  const direct = lightOf(sun), around = lightOf(above), part = (i: 0 | 1 | 2) => (direct[i] * sunStrength * squarely + around[i] * ambientStrength) / Math.PI;
  return [part(0), part(1), part(2)];
}

/** From paint to the numbers that a screen gets, from 0 to 1. */
function screenOf(paint: Rgb, here: Rgb, { colours }: Circumstances): Rgb {
  const light = [paint[0] * here[0], paint[1] * here[1], paint[2] * here[2]] as const;
  if (colours) return grade(colours, light);
  const show = (part: number) => Math.min(1, toScreen(part));
  return [show(light[0]), show(light[1]), show(light[2])];
}

const hex = (shown: Rgb) => `#${shown.map((part) => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;

export const appearanceOf: AppearanceOf = (paint, circumstances) => hex(screenOf(lightOf(paint), lightOn(circumstances), circumstances));

const clip = (value: number) => Math.min(1, Math.max(0, value));

/** Solves three equations with three unknowns, by Cramer's rule. Undefined when they have no single answer. */
function solve(rows: readonly Rgb[], goal: Rgb): Rgb | undefined {
  const size = ([a, b, c]: readonly Rgb[]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  const whole = size(rows), part = (column: number) => size(rows.map((row, i): Rgb => [column === 0 ? goal[i] : row[0], column === 1 ? goal[i] : row[1], column === 2 ? goal[i] : row[2]])) / whole;
  return whole === 0 ? undefined : [part(0), part(1), part(2)];
}

/** Walks from one paint to the one that looks right, with steps that grow bolder while they help. By Levenberg and Marquardt, in cube roots of light, where steps look even. */
function search(start: Rgb, goal: Rgb, here: Rgb, circumstances: Circumstances): { readonly roots: Rgb; readonly off: number } {
  const shownBy = (roots: Rgb) => screenOf([roots[0] ** 3, roots[1] ** 3, roots[2] ** 3], here, circumstances);
  const offBy = (shown: Rgb) => Math.hypot(shown[0] - goal[0], shown[1] - goal[1], shown[2] - goal[2]);
  let roots = start, shown = shownBy(roots), off = offBy(shown), careful = CAREFUL;
  for (let step = 0; step < MOST_STEPS && off > CLOSE && careful < STUCK; step++) {
    /** What a little more of each part of the paint changes on the screen. */
    const changes = [0, 1, 2].map((part): Rgb => {
      const nudge = roots[part] > 0.5 ? -NUDGE : NUDGE, other = shownBy([roots[0] + (part === 0 ? nudge : 0), roots[1] + (part === 1 ? nudge : 0), roots[2] + (part === 2 ? nudge : 0)]);
      return [(other[0] - shown[0]) / nudge, (other[1] - shown[1]) / nudge, (other[2] - shown[2]) / nudge];
    });
    const dot = (one: Rgb, other: Rgb) => one[0] * other[0] + one[1] * other[1] + one[2] * other[2], lack = [goal[0] - shown[0], goal[1] - shown[1], goal[2] - shown[2]] as const;
    const rows = changes.map((one, i): Rgb => [dot(one, changes[0]) + (i === 0 ? careful : 0), dot(one, changes[1]) + (i === 1 ? careful : 0), dot(one, changes[2]) + (i === 2 ? careful : 0)]);
    const way = solve(rows, [dot(changes[0], lack), dot(changes[1], lack), dot(changes[2], lack)]);
    if (!way) break;
    const next = [clip(roots[0] + way[0]), clip(roots[1] + way[1]), clip(roots[2] + way[2])] as const, then = shownBy(next), nextOff = offBy(then);
    if (nextOff < off) { roots = next; shown = then; off = nextOff; careful /= 4; } else careful *= 6;
  }
  return { roots, off };
}

export const paintFor: PaintFor = (wanted, circumstances) => {
  const here = lightOn(circumstances), light = lightOf(wanted), part = (i: number) => parseInt(wanted.slice(i, i + 2), 16) / 255, goal = [part(1), part(3), part(5)] as const;
  const root = (i: 0 | 1 | 2) => Math.cbrt(clip(light[i] / Math.max(here[i], 1e-3)));
  // Some filters press strong colours together, and from there no small step leads back. So a second walk starts from grey.
  const first = search([root(0), root(1), root(2)], goal, here, circumstances), second = first.off > CLOSE * 2 ? search([0.6, 0.6, 0.6], goal, here, circumstances) : first;
  const { roots } = second.off < first.off ? second : first, paint = write([roots[0] ** 3, roots[1] ** 3, roots[2] ** 3]);
  return { paint, difference: differenceOf(appearanceOf(paint, circumstances), wanted, 'everyone') };
};
