import { chance } from '@barington/chance';
import type { HitsView } from './contract.ts';
import { ACTIONS, MANNERS, type Fighters } from './fighters.ts';

/** What a way to strike does to the one it hits. */
interface Blow {
  /** Times the damage of the fighter. */
  readonly damage: number;
  /** It still hits at this many times the reach. */
  readonly reach: number;
  /** Metres that it throws someone back. */
  readonly push: number;
  /** Goes through a shield, and stops whatever the other was doing. */
  readonly breaks: boolean;
}

const SWING: Blow = Object.freeze({ damage: 1, reach: 1.25, push: 0.15, breaks: false });
const THRUST: Blow = Object.freeze({ damage: 0.8, reach: 1.4, push: 0.1, breaks: false });
const BASH: Blow = Object.freeze({ damage: 0.25, reach: 1.15, push: 1.1, breaks: true });
/** Running into someone at the end of a charge. */
export const RAM: Blow = Object.freeze({ damage: 0.5, reach: 0.72, push: 1, breaks: true });

/** How well a fighter must look at someone to see a blow coming. 1 is straight at it. */
const NOTICES = 0.5;
/** What is left of the damage when it is blocked. */
const BLOCKED = 0.12;
/** Metres that a blow pushes someone who blocks it. */
const HOLDS_GROUND = 0.12;
/** A blow from behind hurts this many times as much. */
const FROM_BEHIND = 1.5;
/** How often someone who is hit turns to the one who did it, away from its own enemy. */
const TURNS_TO = 0.4;
/** Hits are up to this much weaker or stronger than usual. */
const HITS_VARY = 0.45;

/** One number per use of chance, so that they do not depend on each other. */
const HIT = 12;
const BLOCK = 9;
const TURN = 19;
const TRIUMPH = 18;

export type Blows = ReturnType<typeof createBlows>;

/** Hitting and being hit. */
export function createBlows(fighters: Fighters) {
  const { places, orders, now, health, damage, reach, action, begun, manner, enemy, wait, shy, eager, begin, become, aimAt, halt, fall, endCharge,
    looksAt } = fighters;

  // Nobody hits more than twice in a step: once at the end of a blow, and once by running into someone.
  const most = health.length * 2;
  const victim = new Uint32Array(most), towardsX = new Float32Array(most), towardsZ = new Float32Array(most), cost = new Float32Array(most), stopped = new Uint8Array(most);
  const hits = { count: 0, victim, towardsX, towardsZ, damage: cost, blocked: stopped } satisfies HitsView;

  /** Hits someone and pushes it in a direction, one metre long. */
  const strike = (unit: number, other: number, blow: Blow, pushX: number, pushZ: number) => {
    const { facingX, facingZ } = places;
    const blocked = action[other] === ACTIONS.block && !blow.breaks, metres = blocked ? HOLDS_GROUND : blow.push * (0.75 + chance(other, now.steps, HIT) * 0.5);
    orders.shove({ unit: other, byX: pushX * metres, byZ: pushZ * metres });
    const harder = blocked ? BLOCKED : facingX[other] * pushX + facingZ[other] * pushZ > NOTICES ? FROM_BEHIND : 1;
    const lost = damage[unit] * blow.damage * harder * (1 + HITS_VARY * (2 * chance(unit, begun[unit], HIT) - 1)), at = hits.count++;
    victim[at] = other;
    towardsX[at] = pushX;
    towardsZ[at] = pushZ;
    cost[at] = lost;
    stopped[at] = blocked ? 1 : 0;
    health[other] -= lost;
    if (health[other] <= 0) { eager[unit] = 4 + chance(unit, begun[unit], TRIUMPH) * 4; shy[unit] = 0; return fall(other); }
    // Whoever holds a blow strikes back at once.
    if (blocked) { wait[other] = 0; return; }
    if (manner[other] === MANNERS.charges) endCharge(other);
    if (blow.breaks || action[other] === ACTIONS.none || action[other] === ACTIONS.taunt) { halt(other); begin(other, ACTIONS.struck); }
    if (enemy[other] === unit || (manner[other] === MANNERS.fights && chance(other, now.steps, TURN) > TURNS_TO)) return;
    aimAt(other, unit);
    become(other, MANNERS.fights);
  };

  const blowOf = (what: number): Blow => (what === ACTIONS.thrust ? THRUST : what === ACTIONS.bash ? BASH : SWING);

  /** The blow of the action lands, if the enemy is still there. */
  const land = (unit: number, distance: number) => {
    const { x, z } = places;
    const other = enemy[unit], blow = blowOf(action[unit]);
    if (distance <= reach[unit] * blow.reach) strike(unit, other, blow, (x[other] - x[unit]) / distance, (z[other] - z[unit]) / distance);
  };

  /**
   * Holds up the shield, this often, if it is free to and sees the other coming. dx and dz lead to the other.
   * Returns whether it did.
   */
  const defend = (unit: number, dx: number, dz: number, distance: number, often: number): boolean => {
    if (action[unit] !== ACTIONS.none || manner[unit] === MANNERS.charges || !looksAt(unit, dx, dz, distance, NOTICES) || chance(unit, now.steps, BLOCK) > often) return false;
    halt(unit);
    begin(unit, ACTIONS.block);
    return true;
  };

  return { strike, land, defend, hits };
}
