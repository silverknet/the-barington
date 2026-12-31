import { chance } from '@barington/chance';
import type { PlaceCommand } from '@barington/crowd';

/** Metres between two knights in formation, and between the two front lines. */
const SPACING = 1.5;
const GAP = 14;
/** Nobody stands exactly in line: metres off at most, to each side. */
const UNEVEN = 0.3;
/** How many times wider an army is than it is deep. */
const WIDE = 2.5;
/** One number per use of chance. */
const SIDEWAYS = 41;
const FORWARDS = 42;
const SPEED = 43;

const filesOf = (unitCount: number) => Math.max(1, Math.ceil(Math.sqrt((unitCount / 2) * WIDE)));

/** Where a knight begins: in ranks, looking at the other army. */
export function placeOf(place: number, team: number, unitCount: number): Omit<PlaceCommand, 'unit' | 'speed' | 'radius'> {
  const files = filesOf(unitCount), side = team === 0 ? -1 : 1, rank = Math.floor(place / files);
  // Every second rank stands between the knights in front of it.
  const x = ((place % files) - (files - 1) / 2 + (rank % 2) * 0.5 - 0.25) * SPACING;
  const offX = (chance(place, team, SIDEWAYS) - 0.5) * 2 * UNEVEN, offZ = (chance(place, team, FORWARDS) - 0.5) * 2 * UNEVEN;
  return { x: x * side + offX, z: side * (GAP / 2 + rank * SPACING) + offZ, facingX: 0, facingZ: -side };
}

/** Some are quicker than others: this many times the usual speed. */
export const paceOf = (unit: number): number => 0.86 + chance(unit, 0, SPEED) * 0.28;

/** Metres from the middle of the field to the furthest knight. */
export const armyReach = (unitCount: number): number => {
  const files = filesOf(unitCount), ranks = Math.ceil(unitCount / 2 / files);
  return Math.max(files * SPACING / 2, GAP / 2 + ranks * SPACING) + 1;
};
