import { chance } from '@barington/chance';
import { createCharacters } from './character.ts';
import type { Actions, CombatDeps, EnlistCommand } from './contract.ts';
import { createLineUp } from './line-up.ts';
import { bandAt } from './warband.ts';

export const ACTIONS: Actions = Object.freeze({ none: 0, swing: 1, struck: 2, fall: 3, thrust: 4, bash: 5, block: 6, taunt: 7 });
export const NOBODY = -1;

/** What a fighter is up to. */
export const MANNERS = Object.freeze({
  approaches: 0,
  /** Stands back and watches until there is room. */
  waits: 1,
  fights: 2,
  /** Goes to a spot of its own choice, to breathe or to get around the others. */
  wanders: 3,
  /** Runs right through the enemy line, and knocks over whoever is in the way. */
  charges: 4,
});

/** Fighters want this much free space, and those who wait want more. */
const ELBOW_ROOM = 0.15;
/** Below this share of its health, a fighter that is not bold backs off, once. */
const HURT = 0.4;

/** One number per use of chance, so that they do not depend on each other. */
const START = 15;
const CALMS = 18;

export type Fighters = ReturnType<typeof createFighters>;

/** What every fighter knows and remembers, and the few ways in which that changes. */
export function createFighters({ units, places, orders, timings }: CombatDeps) {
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
  /** Seconds that it stays eager, whether it has not charged yet, and the number of its warband. */
  const eager = new Float32Array(capacity), fresh = new Uint8Array(capacity), bands = new Int32Array(capacity);
  const lineUp = createLineUp(capacity), now = { steps: 0, seconds: 0 };
  /** How long each action takes and when its blow lands, in seconds, by action number. */
  const lasts = new Float32Array(8), lands = new Float32Array(8);
  for (const name of ['swing', 'thrust', 'bash', 'block', 'struck', 'taunt'] as const) lasts[ACTIONS[name]] = timings[name].seconds;
  for (const name of ['swing', 'thrust', 'bash'] as const) lands[ACTIONS[name]] = timings[name].seconds * timings[name].lands;

  const fights = (unit: number) => enlisted[unit] === 1 && alive[unit] === 1 && action[unit] !== ACTIONS.fall;

  const begin = (unit: number, what: number) => {
    action[unit] = what;
    clock[unit] = 0;
    landed[unit] = lands[what] > 0 ? 0 : 1;
    begun[unit]++;
  };

  /** Changes what a fighter is up to, and keeps count of who fights whom. */
  const become = (unit: number, what: number) => {
    if (manner[unit] === what) return;
    const other = enemy[unit];
    if (other !== NOBODY && manner[unit] === MANNERS.fights) fought[other]--;
    if (other !== NOBODY && what === MANNERS.fights) fought[other]++;
    if (manner[unit] === MANNERS.charges) orders.rush({ unit, pace: 1 });
    manner[unit] = what;
    since[unit] = 0;
    orders.keepSpace({ unit, space: what === MANNERS.fights ? ELBOW_ROOM : what === MANNERS.wanders ? ELBOW_ROOM * 2 : space[unit] });
  };

  const aimAt = (unit: number, other: number) => {
    if (enemy[unit] === other) return;
    if (manner[unit] === MANNERS.fights) become(unit, MANNERS.approaches);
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
    if (manner[unit] === MANNERS.fights) fought[other]--;
    manner[unit] = MANNERS.approaches;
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

  /** Raises its sword at the enemy. */
  const taunt = (unit: number, other: number) => {
    halt(unit);
    watch(unit, other);
    begin(unit, ACTIONS.taunt);
  };

  const fall = (unit: number) => {
    become(unit, MANNERS.approaches);
    aimAt(unit, NOBODY);
    walks[unit] = 0;
    orders.stop(unit);
    orders.makeRoom(unit);
    begin(unit, ACTIONS.fall);
  };

  const lookAround = (unit: number) => aimAt(unit, lineUp.choose(unit, enemy[unit], teams[unit], places.x, places.z, aimedAt, fights));

  /** A charge is over. Eager as it is, it takes on whoever is near. */
  const endCharge = (unit: number) => {
    eager[unit] = 5 + chance(unit, begun[unit], CALMS) * 6;
    become(unit, MANNERS.approaches);
    lookAround(unit);
  };

  /** Whether a unit looks at a place that is dx and dz metres away. */
  const looksAt = (unit: number, dx: number, dz: number, distance: number, well: number) => (places.facingX[unit] * dx + places.facingZ[unit] * dz) / distance > well;

  /** Metres to its enemy. */
  const distanceOf = (unit: number): number => {
    const { x, z } = places, other = enemy[unit];
    if (other === NOBODY) return Infinity;
    const dx = x[other] - x[unit], dz = z[other] - z[unit];
    return Math.sqrt(dx * dx + dz * dz) + 1e-6;
  };

  const enlist = ({ unit, team, type }: EnlistCommand) => {
  enemy[unit] = NOBODY;
  aimedAt[unit] = fought[unit] = 0;
  teams[unit] = team;
  health[unit] = type.health;
  hurtBelow[unit] = type.health * HURT;
  damage[unit] = type.damage;
  reach[unit] = type.reach;
  rest[unit] = type.rest;
  enlisted[unit] = 1;
  walks[unit] = begun[unit] = since[unit] = shy[unit] = eager[unit] = 0;
  fresh[unit] = 1;
  bands[unit] = bandAt(places.x[unit], places.z[unit], team);
  manner[unit] = MANNERS.approaches;
  draw(unit);
  begin(unit, ACTIONS.none);
  orders.keepSpace({ unit, space: space[unit] });
  wait[unit] = chance(unit, 0, START) * 0.8;
  };

  return {
    alive, places, orders, now, lineUp, lasts, lands,
    bold, holds, joins, calm, health, hurtBelow, damage, reach, rest, teams, bands,
    action, begun, clock, landed, manner, enlisted, walks, enemy, aimedAt, fought, wait, since, shy, eager, fresh,
    fights, begin, become, aimAt, forget, halt, walkTo, watch, taunt, fall, lookAround, endCharge, looksAt, distanceOf, enlist,
  };
}
