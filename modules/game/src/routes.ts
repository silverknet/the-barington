import type { Route } from '@barington/patrol';

/** Metres between units in the starting grid. */
const SPACING = 2;
/** Spreads directions evenly without random numbers, so every run is the same. */
const GOLDEN_ANGLE = 2.39996323;

/** Starts units in a square grid, each walking in its own direction. */
export function routeOf(unit: number, unitCount: number): Route {
  const side = Math.ceil(Math.sqrt(unitCount));
  const fromX = ((unit % side) - (side - 1) / 2) * SPACING;
  const fromZ = (Math.floor(unit / side) - (side - 1) / 2) * SPACING;
  const length = 8 + (unit % 13);
  const angle = unit * GOLDEN_ANGLE;
  return { unit, fromX, fromZ, toX: fromX + Math.cos(angle) * length, toZ: fromZ + Math.sin(angle) * length };
}

/** Metres per second, between a walk and a jog. */
export const speedOf = (unit: number): number => 2 + (unit % 7) * 0.25;
