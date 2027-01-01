import type { Eye, Finding, ReviewPalette } from './contract.ts';
import { leastFor } from './apart.ts';
import { differenceOf } from './eyes.ts';
import { see } from './seen.ts';

const EYES: readonly Eye[] = Object.freeze(['everyone', 'without red', 'without green']);
/** Weaker colours count as grey, and darker ones as black. */
const GREY = 0.04;
const BLACK = 0.15;
/** Degrees in which neighbours count as one hue. */
const ONE_HUE = 30;
/** People like two or three hues best, and clearly light next to clearly dark. By O'Donovan, Agarwala and Hertzmann, 2011. */
const MOST_HUES = 3;
const LEAST_LIGHTNESS = 0.5;

/** How many groups these hues form on the circle, where a gap ends a group. A wide group counts for more than one. */
function groupsOf(hues: readonly number[]): number {
  const sorted = hues.toSorted((a, b) => a - b), gaps = sorted.map((hue, i) => ((sorted[i + 1] ?? sorted[0] + 360) - hue));
  if (!sorted.length) return 0;
  // Starts after the largest gap, so that no group is cut in two where the circle closes.
  const start = (gaps.indexOf(Math.max(...gaps)) + 1) % sorted.length;
  let groups = 1, first = sorted[start];
  for (let i = 1; i < sorted.length; i++) {
    const hue = sorted[(start + i) % sorted.length];
    if ((hue - first + 360) % 360 <= ONE_HUE) continue;
    groups++;
    first = hue;
  }
  return groups;
}

export const reviewPalette: ReviewPalette = ({ areas, paints, teams }) => {
  const world = [...areas, ...paints].map(see), strengths = (colours: readonly string[]) => colours.map((colour) => see(colour).strength), lightness = world.map((one) => one.lightness);
  let closest = Infinity;
  for (const [i, team] of teams.entries()) for (const other of [...teams.slice(i + 1), ...areas]) for (const eye of EYES) closest = Math.min(closest, differenceOf(team, other, eye));
  const least = (rule: Finding['rule'], value: number, limit: number): Finding => ({ rule, value, limit, passes: value >= limit });
  const hues = groupsOf(world.filter(({ lightness, strength }) => strength >= GREY && lightness >= BLACK).map(({ hue }) => hue));
  return [
    least('teams apart', closest, leastFor('everyone')),
    least('teams strongest', Math.min(...strengths(teams)) / Math.max(1e-3, ...strengths(areas)), 1),
    least('light and dark', Math.max(...lightness) - Math.min(...lightness), LEAST_LIGHTNESS),
    { rule: 'few hues', value: hues, limit: MOST_HUES, passes: hues <= MOST_HUES },
  ];
};
