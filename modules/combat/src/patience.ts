import { chance } from '@barington/chance';
import { STAND_AT } from './duel.ts';
import { MANNERS, type Fighters } from './fighters.ts';

/** Those who wait let the enemy come this much closer or go this much further before they move, in metres. */
const SLACK = 0.7;
/** Seconds without a chance to fight before someone tries the side. */
const PATIENCE = 5;
/** Fighters that broke through or brought someone down join a fight with this many more in it than usual. */
const EAGER = 2;
/** How often someone who waits raises its sword, each time it looks up. */
const TAUNTS = 0.008;

/** One number per use of chance, so that they do not depend on each other. */
const TAUNT = 10;
const WHERE = 14;
const SIDE = 17;

/** Getting to a fight, and what to do while there is no room in it. */
export function createPatience(fighters: Fighters) {
  const { places, now, lineUp, bold, holds, joins, reach, teams, begun, manner, walks, fought, since, shy, eager, become, halt, walkTo, watch, taunt } = fighters;

  /** Walks up to its enemy, and stands back when others are already fighting it. */
  const approach = (unit: number, other: number, distance: number, renew: boolean) => {
    const { x, z } = places;
    const near = reach[unit] + holds[unit];
    if (distance < near + SLACK && fought[other] < joins[unit] + (eager[unit] > 0 ? EAGER : 0) && shy[unit] <= 0) return become(unit, MANNERS.fights);
    if (distance < near || (manner[unit] === MANNERS.waits && distance < near + SLACK)) {
      become(unit, MANNERS.waits);
      if (distance < near - SLACK && renew) {
        // The fight came too close.
        const back = (near - distance) / distance;
        walkTo(unit, x[unit] + (x[unit] - x[other]) * back, z[unit] + (z[unit] - z[other]) * back);
      } else if (distance > near - SLACK / 2) halt(unit);
      if (!renew) return;
      if (chance(unit, now.steps, TAUNT) < TAUNTS) taunt(unit, other);
      else watch(unit, other);
      return;
    }
    become(unit, MANNERS.approaches);
    if (walks[unit] === 1 && !renew) return;
    const share = 1 - (reach[unit] * STAND_AT) / distance;
    walkTo(unit, x[unit] + (x[other] - x[unit]) * share, z[unit] + (z[other] - z[unit]) * share);
  };

  /** Those who are stuck behind the others for too long walk outwards, so the front gets wider and wraps around the enemy. */
  const tryTheSide = (unit: number, other: number, distance: number) => {
    const { x, z } = places;
    const restless = PATIENCE * (1.6 - bold[unit] + chance(unit, begun[unit], WHERE));
    if (since[unit] < restless || distance < reach[unit] + 1) return;
    since[unit] = 0;
    // Those in the middle know that the way around is long. The nearer to the edge, the more likely they go.
    const side = lineUp.outwards(unit, teams[unit], x, z, (x[other] - x[unit]) / distance, (z[other] - z[unit]) / distance);
    if (chance(unit, now.steps, SIDE) > side * side) return;
    const out = side < 0 ? -1 : 1;
    const far = 4 + chance(unit, now.steps, WHERE) * 8;
    become(unit, MANNERS.wanders);
    // A bit forward too, or everybody would walk along the same line.
    walkTo(unit, x[unit] + (-(z[other] - z[unit]) * out + (x[other] - x[unit]) * 0.25) / distance * far, z[unit] + ((x[other] - x[unit]) * out + (z[other] - z[unit]) * 0.25) / distance * far);
  };

  return { approach, tryTheSide };
}
