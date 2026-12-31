import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat, type EnlistCommand } from '@barington/combat';
import type { MoveCommand } from '@barington/movement';
import budget from '../budget.json' with { type: 'json' };

const DT = 1 / 30;
const NONE = 0, SWING = 1, STRUCK = 2, FALL = 3, THRUST = 4, BASH = 5, BLOCK = 6, TAUNT = 7;
const BLOWS: readonly (number | undefined)[] = [SWING, THRUST, BASH];
const type = { health: 30, damage: 10, reach: 1.5, rest: 0.5, speed: 2, radius: 0.5 };
/** Every movement has its own length here, so mixing them up shows. */
const timings = { swing: { seconds: 1, lands: 0.5 }, thrust: { seconds: 0.8, lands: 0.25 }, bash: { seconds: 1.2, lands: 0.75 }, block: { seconds: 0.7 }, struck: { seconds: 0.5 }, taunt: { seconds: 2 } };

/** Where a unit stands, and the way it looks in radians: 0 is along z. */
type Spot = readonly [x: number, z: number, team: number, look?: number];

/** Units that stand where the test puts them, and remember their orders. */
function field(places: readonly Spot[], fighter: EnlistCommand['type'] = type, turns = true, walks = false) {
  const count = places.length;
  const alive = new Uint8Array(count).fill(1);
  const x = Float32Array.from(places, ([value]) => value), z = Float32Array.from(places, ([, value]) => value);
  const facingX = Float32Array.from(places, ([, , , look = 0]) => Math.sin(look)), facingZ = Float32Array.from(places, ([, , , look = 0]) => Math.cos(look));
  const goals = new Map<number, MoveCommand>();
  const roomy: number[] = [], removed: number[] = [], faced: MoveCommand[] = [], spaces: number[] = [], shoves: MoveCommand[] = [];
  const paces = new Float32Array(count).fill(1);
  const combat = createCombat({
    units: { end: count, alive },
    places: { x, z, facingX, facingZ, speed: new Float32Array(count), ahead: new Float32Array(count) },
    orders: {
      go(command) { goals.set(command.unit, command); },
      stop(unit) { goals.delete(unit); },
      face(command) { const { unit, x: toX, z: toZ } = command; faced.push(command); if (!turns) return; const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), length = Math.hypot(dx, dz); facingX[unit] = dx / length; facingZ[unit] = dz / length; },
      keepSpace({ unit, space }) { spaces[unit] = space; },
      shove(command) { shoves.push(command); if (!walks) return; x[command.unit] = (x[command.unit] ?? 0) + command.x; z[command.unit] = (z[command.unit] ?? 0) + command.z; },
      rush({ unit, pace }) { paces[unit] = pace; },
      makeRoom(unit) { roomy.push(unit); },
    },
    remove(unit) { removed.push(unit); alive[unit] = 0; },
    timings, lieSeconds: 4,
  });
  places.forEach(([, , team], unit) => combat.enlist({ unit, team, type: fighter }));
  /** Walks straight to where it was sent, through everybody. */
  const walk = () => {
    for (const { unit, x: toX, z: toZ } of goals.values()) {
      const dx = toX - (x[unit] ?? 0), dz = toZ - (z[unit] ?? 0), share = Math.min(1, (fighter.speed * (paces[unit] ?? 1) * DT) / (Math.hypot(dx, dz) + 1e-9));
      x[unit] = (x[unit] ?? 0) + dx * share;
      z[unit] = (z[unit] ?? 0) + dz * share;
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
    for (const { unit, x, z } of shoves.splice(0)) found.push({ victim: unit, blow: before[unit ^ 1], after: (steps - (since[unit ^ 1] ?? NaN)) * DT, blocked: before[unit] === BLOCK, fate: action[unit], metres: Math.hypot(x, z), away: unit % 2 ? z > 0 : z < 0 });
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
});

test('rests between two swings', () => {
  const { combat, run } = field([[0, 0, 0], [1.3, 0, 1]], { ...type, damage: 0 });
  combat.enlist({ unit: 1, team: 1, type: { ...type, rest: 1000 } });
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
  const { combat, run, apart } = besieged(16);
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
      if (action[unit] === TAUNT) { taunts.push(unit); assert.ok(apart(0, unit) > type.reach, 'not in the middle of a fight'); }
    }
  });
  assert.ok(new Set(taunts).size >= 3, `${taunts.length} taunts`);
  assert.ok(busy / steps < 5, `${(busy / steps).toFixed(1)} at a time`);
});

test('who brings down an enemy presses on, also into a fight that is crowded', () => {
  const sites = 12, group = 10;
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
  assert.ok(killers.size >= 8, `${killers.size} weak ones fell`);
  const pressed = [...killers.values()].filter(({ close }) => close > 0).length;
  assert.ok(pressed / killers.size > 0.7, `${pressed} of ${killers.size} pressed on`);
});

/** Two armies in three ranks that look at each other from twelve metres away, and walk through each other when they get there. */
const armies = (count: number, fighter: EnlistCommand['type'], files = 16) => field(Array.from({ length: count }, (_, i): Spot => {
  const team = i % 2, k = i >> 1, side = team ? 1 : -1;
  return [(k % files) * 1.5, side * (6 + Math.floor(k / files) * 1.5), team, team ? Math.PI : 0];
}), fighter, true, true);

test('warbands charge together, now and then', () => {
  const count = 96;
  const { combat, paces, run, x, z } = armies(count, { ...type, health: 1e6 });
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
      const fresh = { unit, time, seconds: Infinity };
      charges.push(fresh);
      running.set(unit, fresh);
    }
    most = Math.max(most, running.size);
  });
  assert.ok(charges.length > 15, `${charges.length} charges`);
  assert.ok(most >= 4 && most < count * 0.6, `${most} at once`);
  assert.ok(charges.filter(({ seconds }) => seconds > 7).length <= running.size, 'a charge ends');
  const together = charges.filter((one) => charges.some((other) => other !== one && one.unit % 2 === other.unit % 2 && Math.abs(one.time - other.time) < 1.5
    && Math.hypot((homeX[one.unit] ?? 0) - (homeX[other.unit] ?? 0), (homeZ[one.unit] ?? 0) - (homeZ[other.unit] ?? 0)) < 6)).length;
  assert.ok(together / charges.length > 0.75, `${together} of ${charges.length} with someone from their own band`);
  assert.ok(new Set(charges.map(({ time: when }) => Math.floor(when / 3))).size > 4, 'not everybody at the same time');
  assert.ok(charges.some(({ unit, time: when }) => when - (taunted.get(unit) ?? -99) < 3), 'some raise their swords first');
});

test('a charge knocks enemies aside and ends behind their line, in a fight', () => {
  const count = 96;
  const { combat, paces, shoves, run, apart, x, z } = armies(count, { ...type, health: 1e6 });
  const { action } = combat.actions;
  const charged = new Set<number>(), foughtAfter = new Set<number>(), through = new Set<number>();
  let knocked = 0;
  run(60, () => {
    const front = [0, 1].map((team) => { const all = Array.from({ length: count / 2 }, (_, k) => z[k * 2 + team] ?? 0).sort((a, b) => a - b); return all[all.length >> 1] ?? 0; });
    for (let unit = 0; unit < count; unit++) {
      if ((paces[unit] ?? 1) > 1.5) charged.add(unit);
      else if (charged.has(unit) && BLOWS.includes(action[unit])) foughtAfter.add(unit);
      if (charged.has(unit) && ((z[unit] ?? 0) - (front[1 - (unit % 2)] ?? 0)) * (unit % 2 ? -1 : 1) > 0) through.add(unit);
    }
    for (const { unit, x: dx, z: dz } of shoves.splice(0)) {
      if (Math.hypot(dx, dz) < 0.7 || action[unit] !== STRUCK) continue;
      if (Array.from({ length: count }, (_, other) => other).some((other) => other % 2 !== unit % 2 && (paces[other] ?? 1) > 1.5 && apart(unit, other) < 3)) knocked++;
    }
  });
  assert.ok(knocked > 10, `knocked ${knocked} aside`);
  assert.ok(through.size > charged.size * 0.4, `${through.size} of ${charged.size} got behind the enemy`);
  assert.ok(foughtAfter.size > charged.size * 0.7, `${foughtAfter.size} of ${charged.size} fought after that`);
  assert.ok(x.every(Number.isFinite));
});

test('nobody charges at one enemy with a crowd around it', () => {
  const { paces, run } = besieged(16);
  run(6);
  run(40, () => assert.ok(paces.every((pace) => pace === 1)));
});

function assertBudget({ combat }: ReturnType<typeof field>) {
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const start = performance.now();
    combat.step(DT);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
}

test('a step in a big fight stays within budget', () => {
  assertBudget(field(Array.from({ length: budget.units }, (_, i): Spot => [(i % 50) * 1.3, Math.floor(i / 50) * 1.3, i % 2])));
});

test('a step while the armies charge stays within budget', () => {
  assertBudget(armies(budget.units, type, 50));
});
