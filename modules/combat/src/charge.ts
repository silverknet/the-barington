import { chance } from '@barington/chance';
import { RAM, type Blows } from './blows.ts';
import { ACTIONS, MANNERS, NOBODY, type Fighters } from './fighters.ts';
import { runsFrom, sinceCall } from './warband.ts';

/** The least bold never charge. */
const TIMID = 0.25;
/** Nobody runs further than this to an enemy, in metres, or to one that this many are after already. */
const TOO_FAR = 22;
const CROWD = 5;
/** Seconds after the call in which someone still joins the charge, and the longest that a charge lasts. */
const HEARS = 0.5;
const LONGEST = 5;
/** Seconds before the call at which some of the band raise their swords. */
const RAISES = 2.4;
/** How often a shield stops a charge. */
const BRACES = 0.12;
/** Those who are less bold than this run when a charge hits them, which leaves a hole in the line. */
const PANICS = 0.45;

/** One number per use of chance, so that they do not depend on each other. */
const WHERE = 14;
const TAUNT = 10;
const CHARGE = 18;

/** Warbands that run right through the enemy line, which opens it up and mixes the armies. */
export function createCharges(fighters: Fighters, { strike, defend }: Blows) {
  const { places, orders, now, lineUp, bold, reach, teams, bands, action, begun, aimedAt, since, shy, fresh, fights, become, walkTo,
    endCharge, taunt } = fighters;

  /** Starts a charge, to a place behind the enemy. */
  const run = (unit: number, other: number, distance: number, late: number): boolean => {
    const { x, z } = places;
    const dx = (x[other] - x[unit]) / distance, dz = (z[other] - z[unit]) / distance, far = distance + 4 + late * 10;
    const angle = (chance(unit, begun[unit], WHERE) - 0.5) * 0.6, cos = Math.cos(angle), sin = Math.sin(angle);
    become(unit, MANNERS.charges);
    fresh[unit] = 0;
    orders.rush({ unit, pace: 1.8 + bold[unit] * 0.4 });
    walkTo(unit, x[unit] + (dx * cos - dz * sin) * far, z[unit] + (dx * sin + dz * cos) * far);
    return true;
  };

  /** Follows the call of its warband to raise the sword, and then to charge. Returns whether it did either. */
  const hearsCall = (unit: number, other: number, distance: number): boolean => {
    if (distance > TOO_FAR || bold[unit] < TIMID || shy[unit] > 0 || aimedAt[other] > CROWD) return false;
    // Not everybody hears it at the same moment.
    const late = chance(unit, bands[unit], CHARGE);
    if (fresh[unit] === 1 && distance < runsFrom(bands[unit]) - late * 2) return run(unit, other, distance, late);
    const called = sinceCall(bands[unit], now.seconds) - late;
    if (called > -RAISES && called < HEARS - RAISES && chance(unit, begun[unit], TAUNT) < 0.5) { taunt(unit, other); return true; }
    return called > 0 && called < HEARS && run(unit, other, distance, late);
  };

  const stands = (unit: number) => fights(unit) && action[unit] !== ACTIONS.struck;

  /** Gets out of the way of someone, and needs a while before it dares to fight again. */
  const flee = (unit: number, other: number) => {
    const { x, z } = places;
    const dx = x[unit] - x[other], dz = z[unit] - z[other], far = Math.sqrt(dx * dx + dz * dz) + 1e-6, metres = 2 + chance(unit, now.steps, WHERE) * 3;
    shy[unit] = 2 + metres;
    become(unit, MANNERS.wanders);
    walkTo(unit, x[unit] + (dx / far) * metres, z[unit] + (dz / far) * metres);
  };

  /** Runs on until it arrives, gets stuck, or is stopped by a shield. */
  const charge = (unit: number) => {
    if (since[unit] > LONGEST || (since[unit] > 0.8 && places.speed[unit] < 1)) return endCharge(unit);
    if ((unit + now.steps) % 3 !== 0) return;
    const other = lineUp.nearest(unit, teams[unit], places.x, places.z, reach[unit] * RAM.reach, stands);
    if (other === NOBODY) return;
    const { x, z, facingX, facingZ } = places;
    const dx = x[other] - x[unit], dz = z[other] - z[unit], distance = Math.sqrt(dx * dx + dz * dz) + 1e-6;
    if (defend(other, -dx, -dz, distance, BRACES)) return endCharge(unit);
    // Aside as much as forwards, so that it opens a way.
    const pushX = dx / distance + facingX[unit] * 0.5, pushZ = dz / distance + facingZ[unit] * 0.5, length = Math.sqrt(pushX * pushX + pushZ * pushZ) + 1e-6;
    strike(unit, other, RAM, pushX / length, pushZ / length);
    if (bold[other] < PANICS && fights(other)) flee(other, unit);
  };

  return { hearsCall, charge };
}
