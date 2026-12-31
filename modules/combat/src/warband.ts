import { chance } from '@barington/chance';

/** Metres across. Those who begin in the same square belong to one warband, about ten knights. */
const SIZE = 5;
/** A warband is called to charge once in this many seconds, but this share of the times nobody calls. */
const ROUND = 9;
const QUIET = 0.3;
/** One number per use of chance. */
const BAND = 5;
const CALLS = 6;
const MOMENT = 7;
const FIRST = 21;

/** The number of a warband, from where its members begin. */
export const bandAt = (x: number, z: number, team: number): number =>
  Math.floor(chance(Math.floor(x / SIZE), Math.floor(z / SIZE) * 2 + team, BAND) * 1e6);

/** Metres from the enemy at which a fresh warband starts to run. Some have seen it all before and walk: 0. */
export const runsFrom = (band: number): number => Math.max(0, 6 + (chance(band, 0, FIRST) - 0.25) * 14);

/**
 * Seconds since the last call to charge of a warband. Below 0 the next one is that many seconds away.
 * Nobody keeps count of this: everybody in the band comes to the same answer.
 */
export function sinceCall(band: number, seconds: number): number {
  const time = seconds / ROUND + chance(band, 0, MOMENT), round = Math.floor(time);
  return chance(band, round, CALLS) < QUIET ? -ROUND : (time - round - 0.4) * ROUND;
}
