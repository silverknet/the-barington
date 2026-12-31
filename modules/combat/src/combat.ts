import type { Actions, Combat, CombatDeps } from './contract.ts';

const ACTIONS: Actions = Object.freeze({ none: 0, swing: 1, struck: 2, fall: 3 });
const NOBODY = -1;
/** Looking for the nearest enemy means looking at everybody, so units take turns over this many steps. */
const LOOK_EVERY = 30;
/** Units without an enemy look more often, and orders are renewed this often. */
const ORDER_EVERY = 5;
/** Fighters stand a bit closer than their reach, so a small push does not break up the fight. */
const STAND_AT = 0.85;
/** A swing still hits at this many times the reach. */
const MISS_BEYOND = 1.25;
/** Every ally already on an enemy makes it look this much further away. */
const CROWDED = 0.7;
/** How well a fighter must look at its enemy to swing. 1 is straight at it. */
const AIMED = 0.85;

/** Differs per unit and per swing, but is the same every time the game runs. */
const variation = (unit: number, begun: number) => ((unit * 0.61803 + begun * 0.41421) % 1);

export function createCombat({ units, places, orders, remove, swingSeconds, struckSeconds, swingLands, lieSeconds }: CombatDeps): Combat {
  const { alive } = units;
  const capacity = alive.length;
  const health = new Float32Array(capacity), damage = new Float32Array(capacity), reach = new Float32Array(capacity), rest = new Float32Array(capacity);
  const teams = new Uint8Array(capacity), action = new Uint8Array(capacity), begun = new Uint16Array(capacity);
  const enlisted = new Uint8Array(capacity), walks = new Uint8Array(capacity), landed = new Uint8Array(capacity);
  const enemy = new Int32Array(capacity).fill(NOBODY), attackers = new Int16Array(capacity);
  /** Seconds since the action began, and seconds until the next swing. */
  const clock = new Float32Array(capacity), wait = new Float32Array(capacity);
  /** Everybody who can be attacked, packed together so that looking through them is fast. */
  const standing = new Int32Array(capacity), standingX = new Float32Array(capacity), standingZ = new Float32Array(capacity), standingTeam = new Uint8Array(capacity);
  let standingCount = 0;
  let steps = 0;

  const fights = (unit: number) => enlisted[unit] === 1 && alive[unit] === 1 && action[unit] !== ACTIONS.fall;

  const begin = (unit: number, what: number) => {
    action[unit] = what;
    clock[unit] = 0;
    begun[unit]++;
  };

  const aimAt = (unit: number, other: number) => {
    if (enemy[unit] !== NOBODY) attackers[enemy[unit]]--;
    if (other !== NOBODY) attackers[other]++;
    enemy[unit] = other;
  };

  const halt = (unit: number) => {
    if (walks[unit] === 0) return;
    walks[unit] = 0;
    orders.stop(unit);
  };

  const listStanding = (end: number) => {
    const { x, z } = places;
    standingCount = 0;
    for (let i = 0; i < end; i++) {
      if (!fights(i)) continue;
      standing[standingCount] = i;
      standingX[standingCount] = x[i];
      standingZ[standingCount] = z[i];
      standingTeam[standingCount++] = teams[i];
    }
  };

  const findEnemy = (unit: number) => {
    const { x, z } = places;
    const ax = x[unit], az = z[unit], team = teams[unit], current = enemy[unit];
    let best = NOBODY, least = Infinity;
    for (let k = 0; k < standingCount; k++) {
      const dx = standingX[k] - ax, dz = standingZ[k] - az;
      const square = dx * dx + dz * dz;
      if (square >= least || standingTeam[k] === team) continue;
      const i = standing[k];
      if (!fights(i)) continue;
      const others = attackers[i] - (i === current ? 1 : 0);
      const score = square * (1 + CROWDED * others);
      if (score < least) { least = score; best = i; }
    }
    if (best !== current) aimAt(unit, best);
  };

  const fall = (unit: number) => {
    aimAt(unit, NOBODY);
    walks[unit] = 0;
    orders.stop(unit);
    orders.makeRoom(unit);
    begin(unit, ACTIONS.fall);
  };

  const hit = (unit: number, other: number) => {
    health[other] -= damage[unit];
    if (health[other] <= 0) fall(other);
    else if (action[other] === ACTIONS.none) { halt(other); begin(other, ACTIONS.struck); }
  };

  /** Carries on with what it is doing. Returns whether it is free to do something new. */
  const isFree = (unit: number, distance: number, dt: number): boolean => {
    clock[unit] += dt;
    wait[unit] -= dt;
    if (action[unit] === ACTIONS.none) return true;
    if (action[unit] === ACTIONS.swing && landed[unit] === 0 && clock[unit] >= swingLands * swingSeconds) {
      landed[unit] = 1;
      if (distance <= reach[unit] * MISS_BEYOND) hit(unit, enemy[unit]);
    }
    if (clock[unit] < (action[unit] === ACTIONS.swing ? swingSeconds : struckSeconds)) return false;
    if (action[unit] === ACTIONS.swing) wait[unit] = rest[unit] * (0.5 + variation(unit, begun[unit]));
    action[unit] = ACTIONS.none;
    return true;
  };

  const fight = (unit: number, dt: number) => {
    const { x, z, facingX, facingZ } = places;
    if (enemy[unit] !== NOBODY && !fights(enemy[unit])) aimAt(unit, NOBODY);
    // A fighter that has reached its enemy stays with it.
    if ((unit + steps) % (enemy[unit] === NOBODY ? ORDER_EVERY : LOOK_EVERY) === 0 && (enemy[unit] === NOBODY || walks[unit] === 1)) findEnemy(unit);
    const other = enemy[unit];
    const dx = other === NOBODY ? 0 : x[other] - x[unit], dz = other === NOBODY ? 0 : z[other] - z[unit];
    const distance = other === NOBODY ? Infinity : Math.sqrt(dx * dx + dz * dz) + 1e-6;
    if (!isFree(unit, distance, dt)) return;
    if (other === NOBODY) return halt(unit);

    const renew = (unit + steps) % ORDER_EVERY === 0;
    if (distance > reach[unit]) {
      if (walks[unit] === 1 && !renew) return;
      const share = 1 - (reach[unit] * STAND_AT) / distance;
      walks[unit] = 1;
      return orders.go({ unit, x: x[unit] + dx * share, z: z[unit] + dz * share });
    }
    if (walks[unit] === 1 && distance > reach[unit] * (STAND_AT + 0.05)) return;
    halt(unit);
    if (renew) orders.face({ unit, x: x[other], z: z[other] });
    if (wait[unit] <= 0 && (facingX[unit] * dx + facingZ[unit] * dz) / distance > AIMED) {
      landed[unit] = 0;
      begin(unit, ACTIONS.swing);
    }
  };

  return {
    actions: { action, begun },
    teams,

    enlist({ unit, team, type }) {
      if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`);
      enemy[unit] = NOBODY;
      attackers[unit] = 0;
      teams[unit] = team;
      health[unit] = type.health;
      damage[unit] = type.damage;
      reach[unit] = type.reach;
      rest[unit] = type.rest;
      enlisted[unit] = 1;
      walks[unit] = 0;
      begin(unit, ACTIONS.none);
      wait[unit] = variation(unit, 0) * 0.4;
    },

    step(dt) {
      const { end } = units;
      steps++;
      listStanding(end);
      for (let i = 0; i < end; i++) {
        if (enlisted[i] !== 1 || alive[i] !== 1) continue;
        if (action[i] !== ACTIONS.fall) { fight(i, dt); continue; }
        clock[i] += dt;
        if (clock[i] < lieSeconds) continue;
        enlisted[i] = 0;
        remove(i);
      }
    },
  };
}
