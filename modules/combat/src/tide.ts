import { chance } from '@barington/chance';

/** Metres and seconds after which another side may have the upper hand. */
const WIDE = 13;
const LONG = 11;
const TIDE = 16;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Who has the upper hand at a place and a moment: 1 is all the first team, -1 all the others.
 * It rolls over the battlefield like a wave, so the front bends one way here and the other way there.
 */
export function tideAt(x: number, z: number, seconds: number): number {
  const along = (x + z * 0.6) / WIDE, time = seconds / LONG;
  const cell = Math.floor(along), moment = Math.floor(time);
  const a = smooth(along - cell), t = smooth(time - moment);
  const now = chance(cell, moment, TIDE) * (1 - a) + chance(cell + 1, moment, TIDE) * a;
  const next = chance(cell, moment + 1, TIDE) * (1 - a) + chance(cell + 1, moment + 1, TIDE) * a;
  return (now * (1 - t) + next * t) * 2 - 1;
}
