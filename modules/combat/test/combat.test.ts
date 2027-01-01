import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat, type EnlistCommand } from '@barington/combat';
import type { ShoveCommand } from '@barington/crowd';
import type { MoveCommand } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

const DT = 1 / 30;
const NONE = 0, SWING = 1, STRUCK = 2, FALL = 3, THRUST = 4, BASH = 5, BLOCK = 6, TAUNT = 7;
const BLOWS: readonly (number | undefined)[] = [SWING, THRUST, BASH];
const type = { health: 30, damage: 10, reach: 1.5, rest: 0.5, speed: 2, radius: 0.5 };
/** Every movement has its own length here, so mixing them up shows. */
const timings = { swing: { seconds: 1, lands: 0.5 }, thrust: { seconds: 0.8, lands: 0.25 }, bash: { seconds: 1.2, lands: 0.75 }, block: { seconds: 0.95 }, struck: { seconds: 0.5 }, taunt: { seconds: 2 } };

/** Where a unit stands, and the way it looks in radians: 0 is along z. */
type Spot = readonly [x: number, z: number, team: number, look?: number];

/** Units that stand where the test puts them, and remember their orders. */
function field(places: readonly Spot[], fighter: EnlistCommand['type'] = type, turns = true, walks = false) {
  const count = places.length;
  const alive = new Uint8Array(count).fill(1);
  const x = Float32Array.from(places, ([value]) => value), z = Float32Array.from(places, ([, value]) => value);
  const facingX = Float32Array.from(places, ([, , , look = 0]) => Math.sin(look)), facingZ = Float32Array.from(places, ([, , , look = 0]) => Math.cos(look));
  const goals = new Map<number, MoveCommand>();
  const roomy: number[] = [], removed: number[] = [], faced: MoveCommand[] = [], spaces: number[] = [], shoves: ShoveCommand[] = [];
  const paces = new Float32Array(count).fill(1), speed = new Float32Array(count);
  const combat = createCombat({
    units: { end: count, alive },
    places: { x, z, facingX, facingZ, speed, ahead: new Float32Array(count) },
    orders: {
      go(command) { goals.set(command.unit, command); },
      stop(unit) { goals.delete(unit); },
      face(command) { const { unit, x: toX, z: toZ } = command; faced.push(command); if (!turns) return; const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), length = Math.hypot(dx, dz); facingX[unit] = dx / length; facingZ[unit] = dz / length; },
      keepSpace({ unit, space }) { spaces[unit] = space; },
      shove(command) { shoves.push(command); if (!walks) return; x[command.unit] = (x[command.unit] ?? 0) + command.byX; z[command.unit] = (z[command.unit] ?? 0) + command.byZ; },
      rush({ unit, pace }) { paces[unit] = pace; },
      makeRoom(unit) { roomy.push(unit); },
    },
    remove(unit) { removed.push(unit); alive[unit] = 0; },
    timings, lieSeconds: 4,
  });
  places.forEach(([, , team], unit) => combat.enlist({ unit, team, type: fighter }));
  /** Walks straight to where it was sent, through everybody. */
  const walk = () => {
    speed.fill(0);
    for (const { unit, x: toX, z: toZ } of goals.values()) {
      const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), share = Math.min(1, (fighter.speed * (paces[unit] ?? 1) * DT) / (Math.hypot(dx, dz) + 1e-9));
      x[unit] = (x[unit] ?? 0) + dx * share;
      z[unit] = (z[unit] ?? 0) + dz * share;
      speed[unit] = (Math.hypot(dx, dz) * share) / DT;
    }
  };
  const run = (seconds: number, each = () => {}) => { for (let time = 0; time < seconds - 1e-9; time += DT) { combat.step(DT); if (walks) walk(); each(); } };
  const apart = (a: number, b: number) => Math.hypot((x[a] ?? NaN) - (x[b] ?? NaN), (z[a] ?? NaN) - (z[b] ?? NaN));
  return { combat, goals, roomy, removed, faced, spaces, shoves, paces, x, z, alive, run, apart };
}

test('walks to the nearest enemy, but not into it', () => {
  const { goals, run } = field([[0, 0, 0], [10, 0, 1], [30, 0, 1]]);
  run(1);
  const goal = goals.get(0);
  assert.ok(goal && goal.x > 8 && goal.x < 9.1, `goes to ${goal?.x}`);
});

test('finds an enemy however far away it is', () => {
  for (const [x, z] of [[45, 0], [0, -260], [900, 700]] as const) {
    const { goals, run } = field([[0, 0, 0], [x, z, 1]]);
    run(1);
    const goal = goals.get(0);
    assert.ok(goal && Math.hypot(goal.x - x, goal.z - z) < 1.5, `goes to ${goal?.x}, ${goal?.z}`);
  }
});

test('goes for the nearest of many', () => {
  for (let round = 0; round < 30; round++) {
    const enemies = Array.from({ length: 25 }, (_, i): Spot => { const angle = i * 2.4 + round, far = 4 + ((i * 7919 + round * 104729) % 1000) / 1000 * (10 + round * 2); return [Math.cos(angle) * far, Math.sin(angle) * far, 1]; });
    const { goals, run } = field([[0, 0, 0], ...enemies]);
    run(1);
    const [x, z] = enemies.reduce((best, one) => (Math.hypot(one[0], one[1]) < Math.hypot(best[0], best[1]) ? one : best)), goal = goals.get(0);
    assert.ok(goal && Math.hypot(goal.x - x, goal.z - z) < 1.5, `goes to ${goal?.x}, ${goal?.z} and not to ${x}, ${z}`);
  }
});

test('changes its mind when another enemy comes much closer', () => {
  const { goals, x, run } = field([[0, 0, 0], [9, 0, 1], [-90, 0, 1]]);
  run(2);
  assert.ok((goals.get(0)?.x ?? NaN) > 0);
  x[2] = -4;
  run(1);
  assert.ok((goals.get(0)?.x ?? NaN) < 0, `still goes to ${goals.get(0)?.x}`);
});

test('leaves its own team alone', () => {
  const { combat, goals, run } = field([[0, 0, 0], [1, 0, 0]]);
  run(3);
  assert.equal(goals.size, 0);
  assert.deepEqual(Array.from(combat.actions.action), [NONE, NONE]);
});

/** Pairs of enemies, far away from the other pairs. The second of each looks `look` radians away from z. */
const duels = (count: number, fighter: EnlistCommand['type'], turns = true, walks = false, look = 0) =>
  field(Array.from({ length: count * 2 }, (_, i): Spot => [Math.floor(i / 2) * 100, (i % 2) * 1.3, i % 2, i % 2 ? look : 0]), fighter, turns, walks);

/** Everything that lands in duels: every blow pushes the one it hits. */
function blowsIn({ combat, shoves, run }: ReturnType<typeof field>, seconds: number) {
  const { action, begun } = combat.actions;
  const found: { readonly victim: number; readonly blow: number | undefined; readonly after: number; readonly blocked: boolean; readonly fate: number | undefined; readonly metres: number; readonly away: boolean }[] = [];
  let before = Array.from(action), seen = Array.from(begun), steps = 0;
  const since = before.map(() => 0);
  run(seconds, () => {
    steps++;
    for (const { unit, byX, byZ } of shoves.splice(0)) found.push({ victim: unit, blow: before[unit ^ 1], after: (steps - (since[unit ^ 1] ?? NaN)) * DT, blocked: before[unit] === BLOCK, fate: action[unit], metres: Math.hypot(byX, byZ), away: unit % 2 ? byZ > 0 : byZ < 0 });
    seen.forEach((count, unit) => { if (count !== begun[unit]) since[unit] = steps; });
    before = Array.from(action);
    seen = Array.from(begun);
  });
  return found;
}

test('strikes when the enemy is in reach, and every kind of blow lands at its own moment', () => {
  const all = blowsIn(duels(30, { ...type, damage: 0 }), 30);
  for (const [blow, seconds] of [[SWING, 0.5], [THRUST, 0.2], [BASH, 0.9]] as const) {
    const moments = all.filter((one) => one.blow === blow).map(({ after }) => after);
    assert.ok(moments.length > 10, `${moments.length} times blow ${blow}`);
    assert.ok(moments.every((one) => Math.abs(one - seconds) < 0.05), `blow ${blow} lands after ${moments.map((one) => one.toFixed(2)).join()}`);
  }
  assert.ok(all.every(({ blow }) => BLOWS.includes(blow)));
});

test('a shield stops most of a swing or a thrust, but not a bash', () => {
  // One open swing or thrust brings anybody down here. A bash never does.
  const all = blowsIn(duels(150, { ...type, health: 100, damage: 270 }), 8);
  const first = all.filter(({ victim }, i) => all.findIndex((other) => other.victim >> 1 === victim >> 1) === i);
  const fates = (bash: boolean, blocked: boolean) => [...new Set(first.filter((one) => (one.blow === BASH) === bash && one.blocked === blocked).map(({ fate }) => fate))];
  assert.deepEqual(fates(false, false), [FALL]);
  assert.deepEqual(fates(false, true), [BLOCK]);
  assert.deepEqual(fates(true, true), [STRUCK]);
  const share = first.filter(({ blocked }) => blocked).length / first.length;
  assert.ok(share > 0.05 && share < 0.25, `${(share * 100).toFixed(0)}% was blocked`);
});

test('a blow is only cut short by a hit, and whoever blocks strikes back at once', () => {
  const { combat, run } = duels(40, { ...type, damage: 0, rest: 2 });
  const { action, begun } = combat.actions;
  const whole = [0, timings.swing.seconds, timings.struck.seconds, 0, timings.thrust.seconds, timings.bash.seconds, timings.block.seconds, timings.taunt.seconds];
  let before = Array.from(action), seen = Array.from(begun), steps = 0;
  const since = before.map(() => 0);
  let blocked = 0, answered = 0;
  run(40, () => {
    steps++;
    before.forEach((was, unit) => {
      const is = action[unit] ?? NONE;
      if (seen[unit] === begun[unit]) return;
      if (BLOWS.includes(was) && is !== STRUCK) assert.ok((steps - (since[unit] ?? 0)) * DT > (whole[was] ?? 0) - 0.05, `${was} became ${is}`);
      if (is === BLOCK) blocked++;
      if (was === BLOCK && BLOWS.includes(is) && (steps - (since[unit] ?? 0)) * DT < 1.1) answered++;
      since[unit] = steps;
    });
    before = Array.from(action);
    seen = Array.from(begun);
  });
  assert.ok(blocked > 50 && answered > blocked * 0.6, `answered ${answered} of ${blocked} blows`);
});

test('nobody blocks what it does not see coming, and a blow from behind hurts more', () => {
  const seconds = (look: number) => {
    const { combat, run } = duels(40, { ...type, health: 100 }, false, false, look);
    const fell: number[] = [];
    let steps = 0;
    run(60, () => {
      steps++;
      for (let unit = 1; unit < 80; unit += 2) {
        assert.notEqual(combat.actions.action[unit], BLOCK);
        if (combat.actions.action[unit] === FALL) fell[unit >> 1] ??= steps * DT;
      }
    });
    assert.equal(fell.filter(Boolean).length, 40);
    return fell.reduce((sum, one) => sum + one) / 40;
  };
  const behind = seconds(0), side = seconds(Math.PI / 2);
  assert.ok(behind < side * 0.85, `falls after ${behind.toFixed(1)} seconds from behind, and ${side.toFixed(1)} from the side`);
});

test('a bash throws the enemy back, other blows only push', () => {
  const all = blowsIn(duels(30, { ...type, damage: 0 }), 20);
  assert.ok(all.every(({ away }) => away), 'away from the one who strikes');
  const far = (bash: boolean) => all.filter(({ blow }) => (blow === BASH) === bash).map(({ metres }) => metres);
  assert.ok(Math.min(...far(true)) > 0.7 && Math.max(...far(true)) < 2, `bashed ${far(true).map((one) => one.toFixed(1)).join()} metres`);
  assert.ok(Math.min(...far(false)) > 0 && Math.max(...far(false)) < 0.4, `pushed ${Math.max(...far(false))} metres at most`);
  const usual = (kind: number) => all.filter(({ blow, blocked }) => blow === kind && !blocked).reduce((sum, { metres }, _, { length }) => sum + metres / length, 0);
  assert.ok(usual(THRUST) < usual(SWING) * 0.85, 'a thrust pushes the least');
});

test('rests between two swings', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 0 });
  combat.enlist({ unit: 1, team: 1, type: { ...type, damage: 0, rest: 1000 } });
  const rests: number[] = [];
  let swings = false, since = 0;
  run(20, () => {
    const swinging = BLOWS.includes(combat.actions.action[0]);
    if (swinging && !swings && since > 0) rests.push(since * DT);
    since = swinging ? 0 : since + 1;
    swings = swinging;
  });
  assert.ok(rests.length > 5, `${rests.length} rests`);
  assert.ok(rests.slice(1).every((rest) => rest > 0.2 && rest < 1.5), `rests for ${rests.map((rest) => rest.toFixed(2)).join()} seconds`);
});

test('a hit shows on an enemy that is doing nothing else', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1 });
  combat.enlist({ unit: 1, team: 1, type: { ...type, rest: 100 } });
  let struck = false;
  run(10, () => { struck ||= Array.from(combat.actions.action).includes(STRUCK); });
  assert.ok(struck);
});

test('looks at its enemy before it swings', () => {
  const { combat, faced, run } = field([[0, 0, 0], [1.3, 0, 1]], type, false);
  run(3, () => assert.deepEqual(Array.from(combat.actions.action), [NONE, NONE], 'does not swing at the air'));
  assert.deepEqual([...new Set(faced.map(({ unit }) => unit))].sort(), [0, 1]);
});

test('three hits of ten bring down thirty health', () => {
  const { combat, roomy, run } = field([[0, 0, 0], [1.3, 0, 1]], type);
  run(40);
  const fallen = Array.from(combat.actions.action).filter((action) => action === FALL).length;
  assert.equal(fallen, 1, 'exactly one of the two falls');
  assert.equal(roomy.length, 1, 'and makes room');
});

test('a hit needs time to land and does nothing to an enemy that is gone', () => {
  const { combat, x, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  combat.enlist({ unit: 1, team: 1, type: { ...type, damage: 0 } });
  let moved = false;
  run(6, () => { if (!moved && BLOWS.includes(combat.actions.action[0])) { moved = true; x[1] = 40; } });
  assert.ok(moved);
  assert.notEqual(combat.actions.action[1], FALL);
});

test('a fallen unit is removed after it has lain on the ground', () => {
  const { combat, removed, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  let fell = 0, gone = 0, steps = 0;
  run(12, () => { steps++; if (!fell && Array.from(combat.actions.action).includes(FALL)) fell = steps; if (!gone && removed.length) gone = steps; });
  assert.ok(Math.abs((gone - fell) * DT - 4) < 0.1, `lay for ${(gone - fell) * DT} seconds`);
  assert.equal(removed.length, 1);
});

test('the winner stops when no enemy is left', () => {
  const { combat, goals, run } = field([[0, 0, 0], [1.3, 0, 1], [0, 1.2, 0]], { ...type, damage: 1000 }, true, true);
  run(25);
  assert.equal(goals.size, 0);
  assert.equal(Array.from(combat.actions.action).filter((action) => BLOWS.includes(action)).length, 0);
});

test('the same action twice in a row can be told apart', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1, health: 1000 });
  run(10);
  assert.ok((combat.actions.begun[0] ?? 0) + (combat.actions.begun[1] ?? 0) > 6);
});

test('not everybody attacks the same enemy', () => {
  const { goals, run } = field([...Array.from({ length: 6 }, (_, i) => [0, i * 1.2, 0] as const), ...Array.from({ length: 6 }, (_, i) => [12, i * 1.2, 1] as const)]);
  run(1);
  const rows = new Set(Array.from({ length: 6 }, (_, unit) => Math.round((goals.get(unit)?.z ?? NaN) / 1.2)));
  assert.ok(rows.size >= 3, `only ${rows.size} different enemies`);
});

test('some go for an enemy further away when the nearest has enough attackers', () => {
  const { goals, run } = field([...Array.from({ length: 6 }, (_, i) => [0, i * 0.1, 0] as const), [12, 0, 1], [12, -4, 1]]);
  run(1);
  const near = Array.from({ length: 6 }, (_, unit) => goals.get(unit)?.z ?? NaN).filter((z) => z > -2).length;
  assert.ok(near >= 2 && near <= 4, `${near} of 6 go for the nearest`);
});

test('a new unit with a used number starts fresh', () => {
  const { combat, alive, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 1000 });
  run(12);
  const unit = Array.from(alive).indexOf(0);
  alive[unit] = 1;
  combat.enlist({ unit, team: combat.teams[1 - unit] ?? 0, type });
  run(1);
  assert.equal(combat.actions.action[unit], NONE);
});

/** One enemy that nobody can bring down, in the middle of a ring. */
const besieged = (attackers: number) => field([[0, 0, 1], ...Array.from({ length: attackers }, (_, i) => [Math.cos(i * 2.4) * 8, Math.sin(i * 2.4) * 8, 0] as const)], { ...type, damage: 0 }, true, true);

test('a few fight, the others wait at a distance and watch', () => {
  const { goals, spaces, run, apart, x, z } = besieged(16);
  run(10);
  let most = 0;
  const waiting = new Set(Array.from({ length: 16 }, (_, i) => i + 1));
  run(6, () => {
    let close = 0;
    for (let unit = 1; unit <= 16; unit++) if (apart(0, unit) <= type.reach) { close++; waiting.delete(unit); }
    most = Math.max(most, close);
  });
  assert.ok(most >= 2 && most <= 5, `${most} at once`);
  assert.ok(waiting.size >= 5, `${waiting.size} never went in`);
  const distances = [...waiting].map((unit) => apart(0, unit));
  assert.ok(distances.every((distance) => distance > 1.9 && distance < 6), `waits at ${distances.map((one) => one.toFixed(1)).join()}`);
  assert.ok(new Set(distances.map((distance) => distance.toFixed(1))).size > 3, 'each at a distance of its own');
  assert.ok([...waiting].filter((unit) => !goals.has(unit)).every((unit) => (spaces[unit] ?? 0) > 0.4), 'with space around them');
  const before = [...waiting].map((unit) => [x[unit], z[unit]]);
  run(0.5);
  const moved = [...waiting].filter((unit, i) => x[unit] !== before[i]?.[0] || z[unit] !== before[i]?.[1]);
  assert.ok(moved.length <= waiting.size / 2, 'most of them stand still');
});

test('when a fighter is gone, someone else steps in', () => {
  const { alive, run, apart } = besieged(8);
  run(10);
  const close = () => [1, 2, 3, 4, 5, 6, 7, 8].filter((unit) => alive[unit] === 1 && apart(0, unit) <= type.reach);
  for (let round = 0; round < 4; round++) { for (const unit of close()) alive[unit] = 0; run(4); }
  let anyone = false;
  run(4, () => { anyone ||= close().length > 0; });
  assert.ok(anyone || Array.from(alive).filter(Boolean).length === 1);
});

test('fighters do not stand rooted to the spot', () => {
  const { run, x, z } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 0 }, true, true);
  const spots = new Set<string>();
  run(30, () => spots.add(`${Math.round((x[0] ?? NaN) * 4)},${Math.round((z[0] ?? NaN) * 4)}`));
  assert.ok(spots.size > 4, `${spots.size} different spots`);
});

test('no two duels go the same way', () => {
  const { combat, run } = duels(12, { ...type, health: 60 }, true, true);
  const ends = new Map<number, number>();
  let steps = 0;
  run(60, () => { steps++; Array.from(combat.actions.action).forEach((action, unit) => { const duel = unit >> 1; if (action === FALL && !ends.has(duel)) ends.set(duel, steps); }); });
  assert.equal(ends.size, 12, 'every duel ends');
  assert.ok(new Set([...ends.values()].map((end) => Math.round(end * DT))).size > 5, `end after ${[...ends.values()].map((end) => (end * DT).toFixed(0)).join()} seconds`);
});

test('turns to someone who attacks it from the other side', () => {
  const { faced, run } = field([[0, 0, 0], [0, 1.3, 1], [0, -1.3, 1]], { ...type, damage: 0 });
  run(60);
  assert.ok(faced.some(({ unit, z }) => unit === 0 && z > 0) && faced.some(({ unit, z }) => unit === 0 && z < 0));
});

test('those who wait taunt the enemy now and then', () => {
  const { combat, goals, run, apart } = besieged(16);
  run(8);
  const { action, begun } = combat.actions;
  const taunts: number[] = [], seen = Array.from(begun);
  let busy = 0, steps = 0;
  run(40, () => {
    steps++;
    for (let unit = 0; unit <= 16; unit++) {
      if (action[unit] === TAUNT) busy++;
      if (seen[unit] === begun[unit]) continue;
      seen[unit] = begun[unit] ?? 0;
      if (action[unit] === TAUNT) { taunts.push(unit); assert.ok(apart(0, unit) > type.reach, 'not in the middle of a fight'); assert.ok(!goals.has(unit), 'and stands still'); }
    }
  });
  assert.ok(new Set(taunts).size >= 3, `${taunts.length} taunts`);
  assert.ok(busy / steps < 5, `${(busy / steps).toFixed(1)} at a time`);
});

test('a hit stops whatever someone was doing, except a blow of its own', () => {
  let taunts = 0, charges = 0;
  for (const damage of [10, 1000]) {
    const { combat, goals, paces, shoves, run } = armies(200, { ...type, damage }, 25);
    const { action, begun } = combat.actions;
    let before = Array.from(action), seen = Array.from(begun), rushed = Array.from(paces);
    run(50, () => {
      const hits = shoves.splice(0), thrown = new Set(hits.filter(({ byX, byZ }) => Math.hypot(byX, byZ) > 0.4).map(({ unit }) => unit));
      for (const { unit } of hits) {
        if (before[unit] === TAUNT) assert.ok(action[unit] === STRUCK || action[unit] === FALL, 'stops its taunt');
        // Whoever is run over may flee.
        if (action[unit] === STRUCK && before[unit] !== STRUCK && !thrown.has(unit)) assert.ok(!goals.has(unit), 'and stops walking');
      }
      before.forEach((was, unit) => {
        if (seen[unit] === begun[unit]) return;
        if (action[unit] === TAUNT || action[unit] === BLOCK) assert.ok(!goals.has(unit) && paces[unit] === 1, 'stands still to taunt or to block');
        if (action[unit] !== STRUCK && action[unit] !== FALL) return;
        assert.equal(paces[unit], 1, 'no longer runs');
        if (was === TAUNT) taunts++;
        if ((rushed[unit] ?? 1) > 1) charges++;
        if (action[unit] === FALL) assert.ok(!goals.has(unit));
      });
      before = Array.from(action);
      seen = Array.from(begun);
      rushed = Array.from(paces);
    });
  }
  assert.ok(taunts > 0 && charges > 0, `${taunts} taunts and ${charges} charges were stopped`);
});

test('who brings down an enemy presses on, also into a fight that is crowded', () => {
  const sites = 40, group = 10;
  // One that nobody can bring down with eight around it, and a weak one next to them.
  const { combat, run, apart, x, z } = field(Array.from({ length: sites * group }, (_, i): Spot => {
    const site = Math.floor(i / group) * 200, k = i % group;
    return k === 0 ? [site, 0, 1] : k === 1 ? [site + 6, 0, 1] : [site + Math.cos(k * 0.785) * 3, Math.sin(k * 0.785) * 3, 0];
  }), { ...type, damage: 5, health: 1e6 }, true, true);
  for (let site = 0; site < sites; site++) combat.enlist({ unit: site * group + 1, team: 1, type: { ...type, health: 1 } });
  const killers = new Map<number, { readonly unit: number; close: number }>();
  let steps = 0;
  run(40, () => {
    steps++;
    for (let site = 0; site < sites; site++) {
      const tough = site * group, weak = tough + 1, killer = killers.get(site);
      if (killer && killer.close === 0 && apart(killer.unit, tough) <= type.reach) killer.close = steps;
      if (killer || combat.actions.action[weak] !== FALL) continue;
      const unit = [2, 3, 4, 5, 6, 7, 8, 9].map((k) => tough + k).reduce((best, one) => (Math.hypot((x[one] ?? 0) - (x[weak] ?? 0), (z[one] ?? 0) - (z[weak] ?? 0)) < apart(best, weak) ? one : best));
      killers.set(site, { unit, close: 0 });
    }
  });
  assert.ok(killers.size > sites * 0.8, `${killers.size} weak ones fell`);
  const pressed = [...killers.values()].filter(({ close }) => close > 0).length;
  assert.ok(pressed / killers.size > 0.68, `${pressed} of ${killers.size} pressed on`);
});

/** Two armies in ranks that look at each other across a gap, and walk through each other when they get there. */
const armies = (count: number, fighter: EnlistCommand['type'], files = 16, gap = 12, walks = true) => field(Array.from({ length: count }, (_, i): Spot => {
  const team = i % 2, k = i >> 1, side = team ? 1 : -1;
  return [(k % files) * 1.5, side * (gap / 2 + Math.floor(k / files) * 1.5), team, team ? Math.PI : 0];
}), fighter, true, walks);

test('nobody runs at an enemy that is still far away', () => {
  const { paces, run, z } = armies(96, type, 16, 70);
  let gap = 0;
  run(25, () => {
    if (paces.every((pace) => pace === 1)) return;
    gap ||= Math.min(...z.filter((_, unit) => unit % 2)) - Math.max(...z.filter((_, unit) => unit % 2 === 0));
  });
  assert.ok(gap > 5 && gap < 22, `ran from ${gap} metres`);
});

test('whoever cannot get through stops running', () => {
  const { paces, run } = armies(96, type, 16, 12, false);
  const running = paces.map(() => 0);
  let longest = 0, ran = 0;
  run(12, () => paces.forEach((pace, unit) => { running[unit] = pace > 1 ? (running[unit] ?? 0) + DT : 0; longest = Math.max(longest, running[unit] ?? 0); if (pace > 1) ran++; }));
  assert.ok(ran > 0 && longest < 1.2, `ran on the spot for ${longest.toFixed(1)} seconds`);
});

test('later on, every warband is called again, at a moment of its own', () => {
  // Nobody gets anywhere here, so they keep trying.
  const { paces, run, x, z } = armies(200, type, 25, 12, false);
  const starts = new Map<string, number[]>();
  let before = Array.from(paces), time = 0;
  run(60, () => {
    time += DT;
    before.forEach((was, unit) => {
      if (was > 1 || (paces[unit] ?? 1) === 1 || time < 8) return;
      const band = `${unit % 2} ${Math.floor((x[unit] ?? 0) / 5)} ${Math.floor((z[unit] ?? 0) / 5)}`;
      starts.set(band, [...starts.get(band) ?? [], time]);
    });
    before = Array.from(paces);
  });
  const all = [...starts.values()].flat();
  /** The busiest second and a half, as a share of all. */
  const together = (times: readonly number[]) => Math.max(...times.map((start) => times.filter((one) => one >= start && one < start + 1.5).length)) / times.length;
  assert.ok(all.length > 100, `${all.length} later charges`);
  assert.ok(together(all) < 0.2, `${(together(all) * 100).toFixed(0)}% of all at the same time`);
  let slowest = 0;
  for (const times of starts.values()) {
    // Seconds after the first one of the band, counted from call to call.
    const after = times.map((one) => (one - (times[0] ?? 0) + 1.5) % 9);
    assert.ok(after.every((one) => one < 3.2), `a band stays together, not ${times.map((one) => one.toFixed(1)).join()}`);
    slowest = Math.max(slowest, Math.max(...after) - Math.min(...after));
  }
  assert.ok(slowest > 0.5, 'but not everybody in it reacts as fast');
  assert.ok([...starts.values()].some((times) => times.some((one, i) => i > 0 && one - (times[i - 1] ?? 0) > 13)), 'and now and then nobody calls');
});

test('a warband charges as one: all of them that dare, or nobody', () => {
  const { paces, run, x, z } = armies(600, { ...type, health: 1e6 }, 60);
  const bands = Array.from(x, (one, unit) => `${unit % 2} ${Math.floor(one / 5)} ${Math.floor((z[unit] ?? 0) / 5)}`);
  const ran = new Set<number>();
  run(3.5, () => paces.forEach((pace, unit) => { if (pace > 1) ran.add(unit); }));
  const shares = [...new Set(bands)].map((band) => bands.flatMap((one, unit) => (one === band ? [unit] : []))).filter((members) => members.length >= 6)
    .map((members) => members.filter((unit) => ran.has(unit)).length / members.length);
  assert.ok(shares.length > 20, `${shares.length} warbands`);
  assert.ok(shares.filter((share) => share === 0).length >= 4 && shares.filter((share) => share > 0.5).length >= 4, shares.map((share) => share.toFixed(1)).join(' '));
});

test('members of a warband charge together, to a place behind the enemy, and then stop', () => {
  const count = 96;
  const { combat, goals, paces, run, apart, x, z } = armies(count, { ...type, health: 1e6 });
  const homeX = Array.from(x), homeZ = Array.from(z), taunted = new Map<number, number>();
  const charges: { readonly unit: number; readonly time: number; seconds: number }[] = [], running = new Map<number, (typeof charges)[number]>();
  let time = 0, most = 0;
  run(60, () => {
    time += DT;
    for (let unit = 0; unit < count; unit++) {
      if (combat.actions.action[unit] === TAUNT) taunted.set(unit, time);
      const charge = running.get(unit), fast = (paces[unit] ?? 1) > 1.5;
      if (charge && !fast) { charge.seconds = time - charge.time; running.delete(unit); }
      if (charge || !fast) continue;
      const goal = goals.get(unit), nearest = Math.min(...Array.from({ length: count / 2 }, (_, k) => apart(unit, k * 2 + 1 - (unit % 2))));
      assert.ok(goal && Math.hypot(goal.x - (x[unit] ?? 0), goal.z - (z[unit] ?? 0)) > nearest + 3, 'runs to a place behind the enemy');
      const fresh = { unit, time, seconds: Infinity };
      charges.push(fresh);
      running.set(unit, fresh);
    }
    most = Math.max(most, running.size);
  });
  assert.ok(charges.length > 15, `${charges.length} charges`);
  assert.ok(most >= 4 && most < count * 0.6, `${most} at once`);
  assert.ok(charges.every(({ time: when, seconds }) => Math.min(seconds, time - when) < 5.5), 'a charge ends');
  const together = charges.filter((one) => charges.some((other) => other !== one && one.unit % 2 === other.unit % 2 && Math.abs(one.time - other.time) < 1.5
    && Math.hypot((homeX[one.unit] ?? 0) - (homeX[other.unit] ?? 0), (homeZ[one.unit] ?? 0) - (homeZ[other.unit] ?? 0)) < 6)).length;
  assert.ok(together / charges.length > 0.75, `${together} of ${charges.length} with someone from their own band`);
  assert.ok(charges.some(({ unit, time: when }) => when - (taunted.get(unit) ?? -99) < 3), 'some raise their swords first');
});

test('when two armies meet, some warbands run at each other and others walk', () => {
  const { combat, paces, run } = armies(200, { ...type, health: 1e6 }, 25);
  const ran = new Set<number>();
  run(5, () => {
    paces.forEach((pace, unit) => { if (pace > 1.5) ran.add(unit); });
    if (ran.size === 0) assert.ok(Array.from(combat.actions.action).every((action) => !BLOWS.includes(action)), 'they run before anybody strikes');
  });
  assert.ok(ran.size > 40 && ran.size < 150, `${ran.size} of 200 ran`);
});

test('a charge knocks enemies aside and ends behind their line, in a fight', () => {
  const count = 96;
  const { combat, goals, paces, shoves, run, apart, x, z } = armies(count, { ...type, health: 1e6 });
  const { action } = combat.actions;
  const charged = new Set<number>(), foughtAfter = new Set<number>(), through = new Set<number>();
  let knocked = 0, fled = 0, brave = 0, stopped = 0, again = 0, steps = 0;
  const last = new Map<number, number>(), afraid = new Map<number, number>();
  let blocks = Array.from(action), rushed = Array.from(paces);
  run(60, () => {
    steps++;
    for (let unit = 0; unit < count; unit++) {
      if (BLOWS.includes(action[unit]) && steps - (afraid.get(unit) ?? -999) < 110) { brave++; afraid.delete(unit); }
      if (blocks[unit] === BLOCK || action[unit] !== BLOCK) continue;
      if (rushed.some((pace, other) => pace > 1 && paces[other] === 1 && other % 2 !== unit % 2 && apart(unit, other) < 1.4)) stopped++;
    }
    blocks = Array.from(action);
    rushed = Array.from(paces);
    const front = [0, 1].map((team) => { const all = Array.from({ length: count / 2 }, (_, k) => z[k * 2 + team] ?? 0).sort((a, b) => a - b); return all[all.length >> 1] ?? 0; });
    for (let unit = 0; unit < count; unit++) {
      if ((paces[unit] ?? 1) > 1.5) charged.add(unit);
      else if (charged.has(unit) && BLOWS.includes(action[unit])) foughtAfter.add(unit);
      if (charged.has(unit) && ((z[unit] ?? 0) - (front[1 - (unit % 2)] ?? 0)) * (unit % 2 ? -1 : 1) > 0) through.add(unit);
    }
    for (const { unit, byX, byZ } of shoves.splice(0)) {
      if (Math.hypot(byX, byZ) < 0.7 || action[unit] !== STRUCK) continue;
      const by = Array.from({ length: count }, (_, other) => other).find((other) => other % 2 !== unit % 2 && (paces[other] ?? 1) > 1.5 && apart(unit, other) < 3), goal = goals.get(unit);
      if (by === undefined) continue;
      knocked++;
      if (steps - (last.get(unit) ?? -99) < 12) again++;
      last.set(unit, steps);
      if (goal && Math.hypot(goal.x - (x[by] ?? 0), goal.z - (z[by] ?? 0)) > 3) { fled++; afraid.set(unit, steps); }
    }
  });
  assert.ok(knocked > 10, `knocked ${knocked} aside`);
  assert.ok(again < knocked * 0.1, `${again} of ${knocked} while they were still staggering`);
  assert.ok(brave < fled * 0.3, `${brave} of the ${fled} that ran away fought again at once`);
  assert.ok(stopped >= 2 && stopped < knocked * 0.06, `${stopped} were stopped by a shield`);
  assert.ok(fled > knocked * 0.2 && fled < knocked * 0.8, `${fled} of ${knocked} ran away`);
  assert.ok(through.size > charged.size * 0.4, `${through.size} of ${charged.size} got behind the enemy`);
  assert.ok(foughtAfter.size > charged.size * 0.7, `${foughtAfter.size} of ${charged.size} fought after that`);
  assert.ok(x.every(Number.isFinite));
});

test('nobody charges at one enemy with a crowd around it', () => {
  const { paces, run } = besieged(16);
  run(6);
  run(40, () => assert.ok(paces.every((pace) => pace === 1)));
});

test('tells who was hit in the latest step, and from which side', () => {
  const { combat, shoves, run } = armies(200, type);
  let told = 0, most = 0;
  run(30, () => {
    const { count, victim, towardsX, towardsZ } = combat.hits;
    // Every hit pushes someone, so there are as many of one as of the other.
    assert.equal(count, shoves.length);
    shoves.forEach(({ unit, byX, byZ }, i) => {
      const metres = Math.hypot(byX, byZ);
      assert.equal(victim[i], unit);
      assert.ok(Math.hypot((towardsX[i] ?? NaN) - byX / metres, (towardsZ[i] ?? NaN) - byZ / metres) < 1e-5);
    });
    told += count;
    most = Math.max(most, count);
    shoves.length = 0;
  });
  assert.ok(told > 200 && most > 1, `${told} hits, at most ${most} at once`);
});

test('the damage of all hits together is what brings someone down', () => {
  const { combat, run } = armies(100, type);
  const lost = new Float64Array(100), fallen = new Set<number>();
  run(60, () => {
    const { count, victim, damage } = combat.hits;
    for (let i = 0; i < count; i++) lost[victim[i] ?? NaN] = (lost[victim[i] ?? NaN] ?? NaN) + (damage[i] ?? NaN);
    lost.forEach((sum, unit) => {
      const falls = combat.actions.action[unit] === FALL;
      if (falls === fallen.has(unit)) return;
      if (falls) fallen.add(unit);
      assert.ok(!falls || sum >= type.health - 1e-3, `${unit} fell after ${sum}`);
    });
    lost.forEach((sum, unit) => assert.ok(fallen.has(unit) || sum < type.health + 1e-3, `${unit} stands after ${sum}`));
  });
  assert.ok(fallen.size > 30, `${fallen.size} fell`);
});

test('marks what a shield stopped', () => {
  const { combat, run } = duels(60, { ...type, health: 1e6 });
  const { action } = combat.actions;
  const costs: readonly [number[], number[]] = [[], []];
  let before = Array.from(action);
  run(40, () => {
    const { count, victim, damage, blocked } = combat.hits;
    for (let i = 0; i < count; i++) {
      const unit = victim[i] ?? NaN, stopped = blocked[i] === 1;
      costs[stopped ? 1 : 0].push(damage[i] ?? NaN);
      // Someone may raise its shield in the same step, but nobody blocks without one.
      if (stopped) assert.ok(before[unit] === BLOCK || action[unit] === BLOCK, `${unit} blocked without a shield`);
    }
    before = Array.from(action);
  });
  const [open, stopped] = costs.map((list) => list.reduce((sum, one) => sum + one, 0) / list.length);
  assert.ok(costs[1].length > 30 && stopped !== undefined && open !== undefined && stopped < open / 3, `${costs[1].length} blocked, ${stopped} instead of ${open}`);
});

/** Milliseconds that a step usually takes. */
function timeOf({ combat }: ReturnType<typeof field>): number {
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const start = performance.now();
    combat.step(DT);
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
}

test('a step in a big fight stays within budget', () => {
  const median = timeOf(field(Array.from({ length: budget.units }, (_, i): Spot => [(i % 50) * 1.3, Math.floor(i / 50) * 1.3, i % 2])));
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});

test('a step while the armies charge stays within budget', () => {
  const median = timeOf(armies(budget.units, type, 50));
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
