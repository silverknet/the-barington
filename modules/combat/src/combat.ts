import { chance } from '@barington/chance';
import { createCharacters } from './character.ts';
import type { Actions, Combat, CombatDeps } from './contract.ts';
import { createLineUp } from './line-up.ts';
import { tideAt } from './tide.ts';

const ACTIONS: Actions = Object.freeze({ none: 0, swing: 1, struck: 2, fall: 3 });
const NOBODY = -1;

/** What a fighter is up to. */
const APPROACHES = 0;
/** Stands back and watches until there is room. */
const WAITS = 1;
const FIGHTS = 2;
/** Goes to a spot of its own choice, to breathe or to get around the others. */
const WANDERS = 3;

/** Looking for the nearest enemy means looking at everybody, so units take turns over this many steps. */
const LOOK_EVERY = 30;
/** Units without an enemy look more often, and orders are renewed this often. */
const ORDER_EVERY = 5;
/** Fighters stand a bit closer than their reach, so a small step does not break up the fight. */
const STAND_AT = 0.85;
/** A swing still hits at this many times the reach. */
const MISS_BEYOND = 1.25;
/** How well a fighter must look at its enemy to swing. 1 is straight at it. */
const AIMED = 0.85;
/** Fighters want this much free space, and those who wait want more. */
const ELBOW_ROOM = 0.15;
/** Those who wait let the enemy come this much closer or go this much further before they move, in metres. */
const SLACK = 0.7;
/** Hits are up to this much weaker or stronger than usual. */
const HITS_VARY = 0.45;
/** Below this share of its health, a fighter that is not bold backs off, once. */
const HURT = 0.4;
/** Seconds without a chance to fight before someone tries the side. */
const PATIENCE = 5;
/** Seconds that a fighter tries to reach its enemy before it lets others have a go. */
const GIVES_UP_AFTER = 3;

/** One number per use of chance, so that they do not depend on each other. */
const REST = 11;
const HIT = 12;
const FOOTWORK = 13;
const WHERE = 14;
const START = 15;
const SIDE = 17;

export function createCombat({ units, places, orders, remove, swingSeconds, struckSeconds, swingLands, lieSeconds }: CombatDeps): Combat {
  const { alive } = units;
  const capacity = alive.length;
  const { bold, distance: holds, space, joins, calm, draw } = createCharacters(capacity);
  const health = new Float32Array(capacity), hurtBelow = new Float32Array(capacity), damage = new Float32Array(capacity), reach = new Float32Array(capacity), rest = new Float32Array(capacity);
  const teams = new Uint8Array(capacity), action = new Uint8Array(capacity), begun = new Uint16Array(capacity);
  const enlisted = new Uint8Array(capacity), walks = new Uint8Array(capacity), landed = new Uint8Array(capacity), manner = new Uint8Array(capacity);
  /** Its enemy, how many have it as their enemy, and how many of those are fighting it right now. */
  const enemy = new Int32Array(capacity).fill(NOBODY), aimedAt = new Int16Array(capacity), fought = new Int16Array(capacity);
  /** Seconds since the action began, until the next swing, since it began what it is up to, and until it dares to fight again. */
  const clock = new Float32Array(capacity), wait = new Float32Array(capacity), since = new Float32Array(capacity), shy = new Float32Array(capacity);
  const lineUp = createLineUp(capacity);
  let steps = 0, seconds = 0;

  const fights = (unit: number) => enlisted[unit] === 1 && alive[unit] === 1 && action[unit] !== ACTIONS.fall;

  const begin = (unit: number, what: number) => {
    action[unit] = what;
    clock[unit] = 0;
    begun[unit]++;
  };

  /** Changes what a fighter is up to, and keeps count of who fights whom. */
  const become = (unit: number, what: number) => {
    if (manner[unit] === what) return;
    const other = enemy[unit];
    if (other !== NOBODY && manner[unit] === FIGHTS) fought[other]--;
    if (other !== NOBODY && what === FIGHTS) fought[other]++;
    manner[unit] = what;
    since[unit] = 0;
    orders.keepSpace({ unit, space: what === FIGHTS ? ELBOW_ROOM : what === WANDERS ? ELBOW_ROOM * 2 : space[unit] });
  };

  const aimAt = (unit: number, other: number) => {
    if (enemy[unit] === other) return;
    if (manner[unit] === FIGHTS) become(unit, APPROACHES);
    if (enemy[unit] !== NOBODY) aimedAt[enemy[unit]]--;
    if (other !== NOBODY) aimedAt[other]++;
    enemy[unit] = other;
  };

  /** Someone who is gone no longer keeps an enemy busy. */
  const forget = (unit: number) => {
    const other = enemy[unit];
    enlisted[unit] = 0;
    if (other === NOBODY) return;
    aimedAt[other]--;
    if (manner[unit] === FIGHTS) fought[other]--;
    manner[unit] = APPROACHES;
    enemy[unit] = NOBODY;
  };

  const halt = (unit: number) => {
    if (walks[unit] === 0) return;
    walks[unit] = 0;
    orders.stop(unit);
  };

  const walkTo = (unit: number, x: number, z: number) => {
    walks[unit] = 1;
    orders.go({ unit, x, z });
  };

  const watch = (unit: number, other: number) => orders.face({ unit, x: places.x[other], z: places.z[other] });

  const fall = (unit: number) => {
    aimAt(unit, NOBODY);
    walks[unit] = 0;
    orders.stop(unit);
    orders.makeRoom(unit);
    begin(unit, ACTIONS.fall);
  };

  const hit = (unit: number, other: number) => {
    health[other] -= damage[unit] * (1 + HITS_VARY * (2 * chance(unit, begun[unit], HIT) - 1));
    if (health[other] <= 0) fall(other);
    else if (action[other] === ACTIONS.none) { halt(other); begin(other, ACTIONS.struck); }
  };

  /** After a swing: stays, steps back to breathe, circles around the enemy, or leaves the fight when badly hurt. */
  const chooseFootwork = (unit: number) => {
    const { x, z } = places;
    const other = enemy[unit], what = chance(unit, begun[unit], FOOTWORK), size = chance(unit, begun[unit], WHERE);
    /** Above 0 its side is winning here, so it presses on. Below 0 it gives ground. */
    const tide = tideAt(x[unit], z[unit], seconds) * (teams[unit] === 0 ? 1 : -1);
    const pause = rest[unit] * calm[unit] * (0.5 + chance(unit, begun[unit], REST)) * (1 - tide * 0.4);
    wait[unit] = pause;
    if (other === NOBODY) return;
    const dx = x[unit] - x[other], dz = z[unit] - z[other], far = Math.sqrt(dx * dx + dz * dz) + 1e-6;
    const leaves = health[unit] < hurtBelow[unit] && what > bold[unit];
    if (leaves) { shy[unit] = 3 + size * 5; hurtBelow[unit] = 0; }
    if (leaves || what < 0.35 - tide * 0.5) {
      const back = leaves ? holds[unit] + 1 : 0.4 + size * 0.7 + Math.max(0, -tide) * 1.2;
      wait[unit] = pause + back * 0.5;
      if (leaves) become(unit, WANDERS);
      walkTo(unit, x[unit] + (dx / far) * back, z[unit] + (dz / far) * back);
      return watch(unit, other);
    }
    if (what < 0.7) return;
    const angle = (size - 0.5) * 1.8, cos = Math.cos(angle), sin = Math.sin(angle), share = (reach[unit] * STAND_AT) / far;
    walkTo(unit, x[other] + (dx * cos - dz * sin) * share, z[other] + (dx * sin + dz * cos) * share);
    watch(unit, other);
  };

  /** Carries on with what it is doing. Returns whether it is free to do something new. */
  const isFree = (unit: number, distance: number, dt: number): boolean => {
    clock[unit] += dt;
    wait[unit] -= dt;
    since[unit] += dt;
    shy[unit] -= dt;
    if (action[unit] === ACTIONS.none) return true;
    if (action[unit] === ACTIONS.swing && landed[unit] === 0 && clock[unit] >= swingLands * swingSeconds) {
      landed[unit] = 1;
      if (distance <= reach[unit] * MISS_BEYOND) hit(unit, enemy[unit]);
    }
    if (clock[unit] < (action[unit] === ACTIONS.swing ? swingSeconds : struckSeconds)) return false;
    const swung = action[unit] === ACTIONS.swing;
    action[unit] = ACTIONS.none;
    if (swung) chooseFootwork(unit);
    return true;
  };

  /** Walks up to its enemy, and stands back when others are already fighting it. */
  const approach = (unit: number, other: number, distance: number, renew: boolean) => {
    const { x, z } = places;
    const near = reach[unit] + holds[unit];
    if (distance < near + SLACK && fought[other] < joins[unit] && shy[unit] <= 0) return become(unit, FIGHTS);
    if (distance < near || (manner[unit] === WAITS && distance < near + SLACK)) {
      become(unit, WAITS);
      if (distance < near - SLACK && renew) {
        // The fight came too close.
        const back = (near - distance) / distance;
        walkTo(unit, x[unit] + (x[unit] - x[other]) * back, z[unit] + (z[unit] - z[other]) * back);
      } else if (distance > near - SLACK / 2) halt(unit);
      if (renew) watch(unit, other);
      return;
    }
    become(unit, APPROACHES);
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
    if (chance(unit, steps, SIDE) > side * side) return;
    const out = side < 0 ? -1 : 1;
    const far = 4 + chance(unit, steps, WHERE) * 8;
    become(unit, WANDERS);
    // A bit forward too, or everybody would walk along the same line.
    walkTo(unit, x[unit] + (-(z[other] - z[unit]) * out + (x[other] - x[unit]) * 0.25) / distance * far, z[unit] + ((x[other] - x[unit]) * out + (z[other] - z[unit]) * 0.25) / distance * far);
  };

  const attack = (unit: number, other: number, distance: number, renew: boolean) => {
    const { x, z, facingX, facingZ } = places;
    const dx = x[other] - x[unit], dz = z[other] - z[unit];
    if (distance <= reach[unit]) since[unit] = 0;
    else if (since[unit] > GIVES_UP_AFTER) { shy[unit] = 1 + chance(unit, steps, START) * 2; return become(unit, APPROACHES); }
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
    if ((facingX[unit] * dx + facingZ[unit] * dz) / distance <= AIMED) return;
    landed[unit] = 0;
    begin(unit, ACTIONS.swing);
  };

  const act = (unit: number, dt: number) => {
    const { x, z } = places;
    if (enemy[unit] !== NOBODY && !fights(enemy[unit])) aimAt(unit, NOBODY);
    if (manner[unit] !== FIGHTS && (unit + steps) % (enemy[unit] === NOBODY ? ORDER_EVERY : LOOK_EVERY) === 0) aimAt(unit, lineUp.choose(unit, enemy[unit], teams[unit], x, z, aimedAt, fights));
    const other = enemy[unit];
    const dx = other === NOBODY ? 0 : x[other] - x[unit], dz = other === NOBODY ? 0 : z[other] - z[unit];
    const distance = other === NOBODY ? Infinity : Math.sqrt(dx * dx + dz * dz) + 1e-6;
    if (!isFree(unit, distance, dt)) return;
    if (other === NOBODY) return halt(unit);
    // Not everybody hears the order to charge at the same moment.
    if (wait[unit] > 0 && begun[unit] === 1) return;
    const renew = (unit + steps) % ORDER_EVERY === 0;
    if (manner[unit] === FIGHTS) return attack(unit, other, distance, renew);
    if (manner[unit] === WANDERS) {
      if (since[unit] > 6 || (renew && places.speed[unit] < 0.2 && since[unit] > 1)) become(unit, APPROACHES);
      return;
    }
    if (renew && places.speed[unit] < 0.2) tryTheSide(unit, other, distance);
    if (manner[unit] !== WANDERS) approach(unit, other, distance, renew);
  };

  return {
    actions: { action, begun },
    teams,

    enlist({ unit, team, type }) {
      if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`);
      enemy[unit] = NOBODY;
      aimedAt[unit] = fought[unit] = 0;
      teams[unit] = team;
      health[unit] = type.health;
      hurtBelow[unit] = type.health * HURT;
      damage[unit] = type.damage;
      reach[unit] = type.reach;
      rest[unit] = type.rest;
      enlisted[unit] = 1;
      walks[unit] = begun[unit] = since[unit] = shy[unit] = 0;
      manner[unit] = APPROACHES;
      draw(unit);
      begin(unit, ACTIONS.none);
      orders.keepSpace({ unit, space: space[unit] });
      wait[unit] = chance(unit, 0, START) * 0.8;
    },

    step(dt) {
      const { end } = units;
      steps++;
      seconds += dt;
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
