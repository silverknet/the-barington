import type { Look } from '@barington/style';
import type { ListLooks } from './contract.ts';
import { brightnessOf, combine, GREY, invert, MIDDLE, mix, multiply, STOPS, type Change, type Mixing } from './light.ts';
import { TO_WIDE } from './views.ts';

/** What a look does to brightness that is counted in stops, where 0 is ten stops darker than middle grey and 1 is fifteen brighter. */
interface Recipe {
  /** Around middle grey, which stays the same. */
  readonly contrast: number;
  readonly vividness: number;
  /** Presses dark parts together, once per number. Less is darker, and 1 would change nothing. */
  readonly shadows: readonly number[];
  readonly power: number;
}

/** The numbers are those of the looks for AgX in Blender. */
const LOOKS: readonly (readonly [Look, Recipe])[] = Object.freeze([
  ['none', { contrast: 1, vividness: 1, shadows: [], power: 1 }],
  ['punchy', { contrast: 1, vividness: 1, shadows: [0.2, 0.35], power: 1.0912 }],
  ['very high contrast', { contrast: 1.57, vividness: 0.9, shadows: [], power: 1 }],
  ['high contrast', { contrast: 1.4, vividness: 0.95, shadows: [], power: 1 }],
  ['medium high contrast', { contrast: 1.2, vividness: 1, shadows: [], power: 1 }],
  ['medium low contrast', { contrast: 0.9, vividness: 1.05, shadows: [], power: 1 }],
  ['low contrast', { contrast: 0.8, vividness: 1.1, shadows: [], power: 1 }],
  ['very low contrast', { contrast: 0.7, vividness: 1.15, shadows: [], power: 1 }],
]);
/** The looks count stops in these colours, where even pure red has some green and blue. They mix the ones of Rec. 2020. */
const MIXING: Mixing = Object.freeze([0.0951212, 0.0482516, 0.137319, 0.101439, 0.1118982, 0.0767994]);

/** Where darkening of shadows begins, and where it is strongest. */
const SHADOWS_START = 0.4;
const SHADOWS_END = 0.1;

/** Two parabolas that bend from no change at the start to the given slope at the end, and come back to where they were. */
function pressShadows(x: number, slope: number): number {
  if (x >= SHADOWS_START) return x;
  if (x <= SHADOWS_END) return SHADOWS_END + (x - SHADOWS_END) * slope;
  const half = (SHADOWS_START - SHADOWS_END) / 2, steepest = (3 - slope) / 2;
  const up = x - SHADOWS_END;
  if (up <= half) return SHADOWS_END + up * (slope + (steepest - slope) * up / half / 2);
  const down = SHADOWS_START - x;
  return SHADOWS_START - down * (1 + (steepest - 1) * down / half / 2);
}

export const listLooks: ListLooks = () => LOOKS.map(([name]) => name);

/** Counts light in stops, changes contrast around middle grey, and counts back. */
export function lookOf(look: Look): Change {
  const { contrast, vividness, shadows, power } = LOOKS.find(([name]) => name === look)?.[1] ?? LOOKS[0][1];
  const there = combine(mix(MIXING), TO_WIDE), back = invert(there);
  return (colour) => {
    multiply(there, colour);
    for (let i = 0; i < 3; i++) {
      let value = Math.log2(Math.max(colour[i], 1e-10) / MIDDLE) / STOPS + GREY;
      for (const slope of shadows) value = pressShadows(value, slope);
      if (power !== 1) value = Math.max(value, 0) ** power;
      colour[i] = (value - GREY) * contrast + GREY;
    }
    const middle = brightnessOf(colour[0], colour[1], colour[2]);
    for (let i = 0; i < 3; i++) colour[i] = MIDDLE * 2 ** ((middle + (colour[i] - middle) * vividness - GREY) * STOPS);
    multiply(back, colour);
  };
}
