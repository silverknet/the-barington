import { createBlows } from './blows.ts';
import { createCharges } from './charge.ts';
import type { Combat, CombatDeps } from './contract.ts';
import { createDuels } from './duel.ts';
import { ACTIONS, createFighters, MANNERS, NOBODY } from './fighters.ts';
import { createPatience } from './patience.ts';

/** Looking around for a better enemy takes time, so units take turns over this many steps. */
const LOOK_EVERY = 15;
/** Those whose enemy is this many metres away look less often. */
const FAR = 10;
const LOOK_FAR_EVERY = 60;
/** Units without an enemy look more often, and orders are renewed this often. */
const ORDER_EVERY = 5;

export function createCombat(deps: CombatDeps): Combat {
  const { units, remove, lieSeconds } = deps;
  const fighters = createFighters(deps);
  const { alive, places, now, lineUp, lasts, lands, teams, action, begun, clock, landed, manner, enlisted, enemy, wait, since, shy, eager, fights,
    become, aimAt, forget, halt, lookAround, distanceOf, enlist } = fighters;
  const blows = createBlows(fighters), { land, hits } = blows;
  const { hearsCall, charge } = createCharges(fighters, blows);
  const { attack, chooseFootwork } = createDuels(fighters, blows);
  const { approach, tryTheSide } = createPatience(fighters);

  /** Carries on with what it is doing. Returns whether it is free to do something new. */
  const isFree = (unit: number, distance: number, dt: number): boolean => {
    clock[unit] += dt;
    wait[unit] -= dt;
    since[unit] += dt;
    shy[unit] -= dt;
    eager[unit] -= dt;
    const what = action[unit];
    if (what === ACTIONS.none) return true;
    if (landed[unit] === 0 && clock[unit] >= lands[what]) { landed[unit] = 1; land(unit, distance); }
    if (clock[unit] < lasts[what]) return false;
    action[unit] = ACTIONS.none;
    if (lands[what] > 0) chooseFootwork(unit);
    return true;
  };

  const act = (unit: number, dt: number) => {
    if (enemy[unit] !== NOBODY && !fights(enemy[unit])) aimAt(unit, NOBODY);
    let distance = distanceOf(unit);
    const every = enemy[unit] === NOBODY ? ORDER_EVERY : distance > FAR ? LOOK_FAR_EVERY : LOOK_EVERY;
    if (manner[unit] !== MANNERS.fights && (unit + now.steps) % every === 0) { lookAround(unit); distance = distanceOf(unit); }
    const other = enemy[unit];
    if (!isFree(unit, distance, dt)) return;
    if (manner[unit] === MANNERS.charges) return charge(unit);
    if (other === NOBODY) return halt(unit);
    // Not everybody hears the order to charge at the same moment.
    if (wait[unit] > 0 && begun[unit] === 1) return;
    const renew = (unit + now.steps) % ORDER_EVERY === 0;
    if (manner[unit] === MANNERS.fights) return attack(unit, other, distance, renew);
    if (manner[unit] === MANNERS.wanders) {
      if (since[unit] > 6 || (renew && places.speed[unit] < 0.2 && since[unit] > 1)) become(unit, MANNERS.approaches);
      return;
    }
    if (renew && hearsCall(unit, other, distance)) return;
    if (renew && places.speed[unit] < 0.2) tryTheSide(unit, other, distance);
    if (manner[unit] !== MANNERS.wanders) approach(unit, other, distance, renew);
  };

  return {
    actions: { action, begun },
    hits,
    teams,

    enlist(command) {
      if (alive[command.unit] !== 1) throw new Error(`unit ${command.unit} is not alive`);
      enlist(command);
    },

    step(dt) {
      const { end } = units;
      now.steps++;
      now.seconds += dt;
      hits.count = 0;
      lineUp.list(end, places.x, places.z, teams, fights);
      for (let i = 0; i < end; i++) {
        if (enlisted[i] !== 1) continue;
        if (alive[i] !== 1) { forget(i); continue; }
        if (action[i] !== ACTIONS.fall) { act(i, dt); continue; }
        clock[i] += dt;
        if (clock[i] < lieSeconds) continue;
        enlisted[i] = 0;
        remove(i);
      }
    },
  };
}
