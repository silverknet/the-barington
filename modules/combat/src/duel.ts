import { chance } from '@barington/chance';
import type { Blows } from './blows.ts';
import { ACTIONS, MANNERS, NOBODY, type Fighters } from './fighters.ts';
import { tideAt } from './tide.ts';

/** Fighters stand a bit closer than their reach, so a small step does not break up the fight. */
export const STAND_AT = 0.85;
/** How well a fighter must look at its enemy to strike. 1 is straight at it. */
const AIMED = 0.85;
/** The share of the blows it sees coming that a fighter blocks. */
const BLOCKS = 0.35;
/** Seconds that a fighter tries to reach its enemy before it lets others have a go. */
const GIVES_UP_AFTER = 3;

/** One number per use of chance, so that they do not depend on each other. */
const KIND = 8;
const REST = 11;
const FOOTWORK = 13;
const WHERE = 14;
const START = 15;

/** Fighting one enemy: choosing a blow, and what to do after it. */
export function createDuels(fighters: Fighters, { defend }: Blows) {
  const { places, now, bold, holds, calm, health, hurtBelow, reach, rest, teams, begun, walks, enemy, wait, since, shy, eager, begin, become, halt,
    walkTo, watch, looksAt } = fighters;

  /** After a blow: stays, steps back to breathe, circles around the enemy, or leaves the fight when badly hurt. */
  const chooseFootwork = (unit: number) => {
    const { x, z } = places;
    const other = enemy[unit], what = chance(unit, begun[unit], FOOTWORK), size = chance(unit, begun[unit], WHERE);
    /** Above 0 its side is winning here, so it presses on. Below 0 it gives ground. */
    const tide = tideAt(x[unit], z[unit], now.seconds) * (teams[unit] === 0 ? 1 : -1);
    const pause = rest[unit] * calm[unit] * (0.5 + chance(unit, begun[unit], REST)) * (1 - tide * 0.4) * (eager[unit] > 0 ? 0.6 : 1);
    wait[unit] = pause;
    if (other === NOBODY) return;
    const dx = x[unit] - x[other], dz = z[unit] - z[other], far = Math.sqrt(dx * dx + dz * dz) + 1e-6;
    const leaves = health[unit] < hurtBelow[unit] && what > bold[unit];
    if (leaves) { shy[unit] = 3 + size * 5; hurtBelow[unit] = 0; }
    if (leaves || what < 0.35 - tide * 0.5) {
      const back = leaves ? holds[unit] + 1 : 0.4 + size * 0.7 + Math.max(0, -tide) * 1.2;
      wait[unit] = pause + back * 0.5;
      if (leaves) become(unit, MANNERS.wanders);
      walkTo(unit, x[unit] + (dx / far) * back, z[unit] + (dz / far) * back);
      return watch(unit, other);
    }
    if (what < 0.7) return;
    const angle = (size - 0.5) * 1.8, cos = Math.cos(angle), sin = Math.sin(angle), share = (reach[unit] * STAND_AT) / far;
    walkTo(unit, x[other] + (dx * cos - dz * sin) * share, z[other] + (dx * sin + dz * cos) * share);
    watch(unit, other);
  };

  /** Stays with its enemy, and strikes when it is ready. */
  const attack = (unit: number, other: number, distance: number, renew: boolean) => {
    const { x, z } = places;
    const dx = x[other] - x[unit], dz = z[other] - z[unit];
    if (distance <= reach[unit]) since[unit] = 0;
    else if (since[unit] > GIVES_UP_AFTER) { shy[unit] = 1 + chance(unit, now.steps, START) * 2; return become(unit, MANNERS.approaches); }
    if (renew) watch(unit, other);
    // Until it has caught its breath, it finishes its footwork.
    if (wait[unit] > 0) return;
    // Once it walks it comes a bit closer than it needs, so a small step does not break up the fight.
    if (distance > reach[unit] * (walks[unit] === 1 ? STAND_AT + 0.05 : 1)) {
      if (walks[unit] === 1 && !renew) return;
      const share = 1 - (reach[unit] * STAND_AT) / distance;
      walkTo(unit, x[unit] + dx * share, z[unit] + dz * share);
      return watch(unit, other);
    }
    halt(unit);
    if (!looksAt(unit, dx, dz, distance, AIMED)) return;
    const kind = chance(unit, begun[unit], KIND);
    begin(unit, kind < 0.08 + bold[unit] * 0.14 ? ACTIONS.bash : kind < 0.48 ? ACTIONS.thrust : ACTIONS.swing);
    defend(other, -dx, -dz, distance, BLOCKS);
  };

  return { attack, chooseFootwork };
}
