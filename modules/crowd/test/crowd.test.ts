import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCrowd, type Crowd } from '@barington/crowd';
import budget from '../budget.json' with { type: 'json' };

const DT = 1 / 30;
const standing = { facingX: 0, facingZ: 1, speed: 2, radius: 0.5 };
const crowdOf = (count: number) => createCrowd({ units: { end: count, alive: new Uint8Array(count).fill(1) } });
const run = (crowd: Crowd, seconds: number) => { for (let time = 0; time < seconds; time += DT) crowd.step(DT); };
const at = ({ view }: Crowd, unit: number) => ({ x: view.x[unit] ?? NaN, z: view.z[unit] ?? NaN });
const apart = (crowd: Crowd, a: number, b: number) => Math.hypot(at(crowd, a).x - at(crowd, b).x, at(crowd, a).z - at(crowd, b).z);

function closestPair(crowd: Crowd, count: number): number {
  let closest = Infinity;
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) closest = Math.min(closest, apart(crowd, a, b));
  return closest;
}

test('walks to a point at its own speed and stays there', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 8, z: 0 });
  run(crowd, 2);
  assert.ok(Math.abs((crowd.view.speed[0] ?? NaN) - 2) < 0.05, `walks ${crowd.view.speed[0]} m/s`);
  assert.ok(at(crowd, 0).x > 3 && at(crowd, 0).x <= 4.1);
  run(crowd, 4);
  assert.ok(Math.hypot(at(crowd, 0).x - 8, at(crowd, 0).z) < 0.1);
  assert.ok((crowd.view.speed[0] ?? NaN) < 0.01);
});

test('turns to where it walks, without jumping', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 0, z: -20 });
  crowd.step(DT);
  assert.ok((crowd.view.facingZ[0] ?? NaN) > 0.5, 'cannot turn around in one step');
  run(crowd, 1.5);
  assert.ok((crowd.view.facingZ[0] ?? NaN) < -0.99, 'looks where it walks');
  assert.ok(Math.abs(Math.hypot(crowd.view.facingX[0] ?? NaN, crowd.view.facingZ[0] ?? NaN) - 1) < 1e-3);
});

test('turns the short way, left and right', () => {
  for (const side of [-1, 1]) {
    const crowd = crowdOf(1);
    crowd.place({ unit: 0, x: 0, z: 0, ...standing });
    crowd.face({ unit: 0, x: side, z: 0 });
    run(crowd, 0.25);
    assert.ok((crowd.view.facingX[0] ?? NaN) * side > 0.95, `looks ${crowd.view.facingX[0]} after a quarter of a second`);
  }
});

test('gets up to speed instead of jumping to it', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 8, z: 0 });
  crowd.step(DT);
  assert.ok(at(crowd, 0).x > 0 && at(crowd, 0).x < DT, `moved ${at(crowd, 0).x} metres in the first step`);
});

test('a unit that is placed stands still, whatever it did before', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 50, z: 0 });
  run(crowd, 1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  assert.equal(crowd.view.speed[0], 0);
  crowd.step(DT);
  assert.deepEqual(at(crowd, 0), { x: 0, z: 0 });
});

test('stops when told, and looks at a point when told', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 50, z: 0 });
  run(crowd, 1);
  crowd.stop(0);
  run(crowd, 1);
  const { x } = at(crowd, 0);
  crowd.face({ unit: 0, x, z: -5 });
  run(crowd, 1);
  assert.equal(at(crowd, 0).x, x);
  assert.ok((crowd.view.facingZ[0] ?? NaN) < -0.99);
});

test('two units never stand inside each other', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: 0.1, z: 0, ...standing });
  run(crowd, 1);
  assert.ok(apart(crowd, 0, 1) > 0.95, `${apart(crowd, 0, 1)} apart`);
});

test('even two units on exactly the same spot come apart', () => {
  const crowd = crowdOf(2);
  for (const unit of [0, 1]) crowd.place({ unit, x: 3, z: 3, ...standing });
  run(crowd, 1);
  assert.ok(apart(crowd, 0, 1) > 0.95, `${apart(crowd, 0, 1)} apart`);
});

test('two units that meet walk around each other', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: -5, z: 0, ...standing });
  crowd.place({ unit: 1, x: 5, z: 0, ...standing });
  crowd.go({ unit: 0, x: 5, z: 0 });
  crowd.go({ unit: 1, x: -5, z: 0 });
  let closest = Infinity;
  for (let i = 0; i < 9 / DT; i++) { crowd.step(DT); closest = Math.min(closest, apart(crowd, 0, 1)); }
  assert.ok(at(crowd, 0).x > 4.5 && at(crowd, 1).x < -4.5, 'both arrive');
  assert.ok(closest > 0.9, `came as close as ${closest}`);
});

test('a hundred units sent to one point pack together without overlapping', () => {
  const crowd = crowdOf(100);
  for (let unit = 0; unit < 100; unit++) {
    crowd.place({ unit, x: (unit % 10) * 2, z: Math.floor(unit / 10) * 2, ...standing });
    crowd.go({ unit, x: 9, z: 9 });
  }
  run(crowd, 12);
  assert.ok(closestPair(crowd, 100) > 0.85, `closest pair is ${closestPair(crowd, 100)} apart`);
});

test('works far from the centre of the map', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: -5000, z: 7000, ...standing });
  crowd.place({ unit: 1, x: -5000.1, z: 7000, ...standing });
  run(crowd, 1);
  assert.ok(apart(crowd, 0, 1) > 0.95);
});

test('others walk straight through a unit that made room', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: -3, z: 0, ...standing });
  crowd.makeRoom(0);
  crowd.go({ unit: 1, x: 3, z: 0 });
  run(crowd, 4);
  assert.deepEqual(at(crowd, 0), { x: 0, z: 0 });
  assert.ok(Math.abs(at(crowd, 1).z) < 1e-3);
});

test('a unit that is not alive is in nobody\'s way', () => {
  const alive = new Uint8Array(2).fill(1);
  const crowd = createCrowd({ units: { end: 2, alive } });
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: 0.4, z: 0, ...standing });
  alive[0] = 0;
  run(crowd, 1);
  assert.deepEqual(at(crowd, 1), { x: 0.4, z: 0 });
});

test('forgets a unit that died, even if its number is used again', () => {
  const alive = new Uint8Array(2).fill(1);
  const crowd = createCrowd({ units: { end: 2, alive } });
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: 9, z: 0, ...standing });
  crowd.go({ unit: 0, x: 50, z: 0 });
  crowd.makeRoom(0);
  alive[0] = 0;
  run(crowd, 1);
  alive[0] = 1;
  crowd.place({ unit: 0, x: 8.9, z: 0, ...standing });
  run(crowd, 1);
  assert.ok(apart(crowd, 0, 1) > 0.95, 'takes room again');
  assert.ok(at(crowd, 0).x < 10, 'does not walk to its old goal');
});

test('refuses orders for a unit that is not alive', () => {
  const crowd = createCrowd({ units: { end: 1, alive: [0] } });
  assert.throws(() => crowd.go({ unit: 0, x: 1, z: 1 }), /unit 0 /);
});

/** How far each unit walks and how much it turns, on average per second. */
function unrest(crowd: Crowd, count: number, seconds: number) {
  let walked = 0, turned = 0;
  for (let time = 0; time < seconds; time += DT) {
    const before = Array.from({ length: count }, (_, unit) => ({ ...at(crowd, unit), fx: crowd.view.facingX[unit] ?? NaN, fz: crowd.view.facingZ[unit] ?? NaN }));
    crowd.step(DT);
    before.forEach(({ x, z, fx, fz }, unit) => {
      walked += Math.hypot(at(crowd, unit).x - x, at(crowd, unit).z - z);
      turned += Math.acos(Math.min(1, fx * (crowd.view.facingX[unit] ?? NaN) + fz * (crowd.view.facingZ[unit] ?? NaN)));
    });
  }
  return { walked: walked / count / seconds, turned: (turned / count / seconds) * (180 / Math.PI) };
}

test('a crowd that cannot get any further stands still, and does not shove those in front, whoever has the lowest number', () => {
  const ring = 12, count = 100;
  for (const numbered of [(place: number) => place, (place: number) => count - 1 - place]) {
    const crowd = crowdOf(count);
    for (let place = 0; place < count; place++) {
      const unit = numbered(place), angle = (place / ring) * 2 * Math.PI, guard = place < ring, k = place - ring;
      crowd.place({ unit, x: guard ? Math.cos(angle) * 2.1 : (k % 11) * 1.4 - 7, z: guard ? Math.sin(angle) * 2.1 : 5 + Math.floor(k / 11) * 1.4, ...standing });
      if (guard) continue;
      crowd.keepSpace({ unit, space: 0.6 });
      crowd.go({ unit, x: 0, z: 0 });
    }
    const guards = Array.from({ length: ring }, (_, place) => at(crowd, numbered(place)));
    run(crowd, 25);
    const { walked, turned } = unrest(crowd, count, 3);
    assert.ok(turned < 5, `turns ${turned.toFixed(1)} degrees per second`);
    assert.ok(walked < 0.05, `walks ${walked.toFixed(3)} metres per second`);
    guards.forEach(({ x, z }, place) => assert.ok(Math.hypot(at(crowd, numbered(place)).x - x, at(crowd, numbered(place)).z - z) < 0.15, `guard ${place} was pushed away`));
  }
});

test('units that want space spread out, and then stand still', () => {
  const count = 64;
  const crowd = crowdOf(count);
  for (let unit = 0; unit < count; unit++) { crowd.place({ unit, x: (unit % 8) * 1.05, z: Math.floor(unit / 8) * 1.05, ...standing }); crowd.keepSpace({ unit, space: 1 }); }
  run(crowd, 20);
  let sum = 0;
  for (let a = 0; a < count; a++) { let nearest = Infinity; for (let b = 0; b < count; b++) if (a !== b) nearest = Math.min(nearest, apart(crowd, a, b)); sum += nearest; }
  assert.ok(sum / count > 1.4, `the nearest is ${(sum / count).toFixed(2)} metres away`);
  assert.ok(unrest(crowd, count, 2).walked < 0.05);
});

test('stops before it comes too close to someone in front', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: 0, z: -8, ...standing });
  crowd.keepSpace({ unit: 1, space: 1 });
  crowd.go({ unit: 1, x: 0, z: 0 });
  run(crowd, 8);
  assert.ok(apart(crowd, 0, 1) > 1.8 && apart(crowd, 0, 1) < 2.3, `${apart(crowd, 0, 1)} apart`);
  assert.deepEqual(at(crowd, 0), { x: 0, z: 0 });
});

test('steps back while it keeps looking at a point', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 0, z: -3 });
  crowd.face({ unit: 0, x: 0, z: 9 });
  run(crowd, 1);
  assert.ok(at(crowd, 0).z < -1);
  assert.ok((crowd.view.facingZ[0] ?? NaN) > 0.99);
  assert.ok((crowd.view.ahead[0] ?? NaN) < -1.5, `goes ${crowd.view.ahead[0]} m/s ahead`);
});

test('a shove moves a unit as far as it says, fast at first, and then it is over', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.shove({ unit: 0, byX: 1.2, byZ: 0 });
  run(crowd, 0.2);
  assert.ok(at(crowd, 0).x > 0.7, `${at(crowd, 0).x} metres after a fifth of a second`);
  run(crowd, 2);
  assert.ok(Math.abs(at(crowd, 0).x - 1.2) < 0.08 && at(crowd, 0).z === 0, `ends at ${at(crowd, 0).x}`);
  assert.ok((crowd.view.speed[0] ?? NaN) < 0.01);
  assert.ok((crowd.view.facingZ[0] ?? NaN) > 0.99, 'still looks the same way');
});

test('two shoves at once count both', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.shove({ unit: 0, byX: 0.5, byZ: 0 });
  crowd.shove({ unit: 0, byX: 0, byZ: 0.5 });
  run(crowd, 2);
  assert.ok(Math.hypot(at(crowd, 0).x - 0.5, at(crowd, 0).z - 0.5) < 0.05);
});

test('a shoved unit bumps into those behind it', () => {
  const crowd = crowdOf(3);
  for (const unit of [0, 1, 2]) crowd.place({ unit, x: unit * 1.05, z: 0, ...standing });
  crowd.shove({ unit: 0, byX: 1.5, byZ: 0 });
  run(crowd, 1);
  assert.ok(at(crowd, 1).x > 1.2 && at(crowd, 2).x > 2.2, `${at(crowd, 1).x} and ${at(crowd, 2).x}`);
  assert.ok(closestPair(crowd, 3) > 0.9);
});

test('someone who rushes runs, until told to walk again', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.go({ unit: 0, x: 100, z: 0 });
  crowd.rush({ unit: 0, pace: 2 });
  run(crowd, 2);
  assert.ok(Math.abs((crowd.view.speed[0] ?? NaN) - 4) < 0.1, `${crowd.view.speed[0]} m/s`);
  crowd.rush({ unit: 0, pace: 1 });
  run(crowd, 2);
  assert.ok(Math.abs((crowd.view.speed[0] ?? NaN) - 2) < 0.1, `${crowd.view.speed[0]} m/s`);
});

/** Three ranks that hardly leave a gap, and one unit that wants to get to the other side. How far it comes in five seconds. */
function breakThrough(pace: number) {
  const files = 15, count = files * 3 + 1, last = count - 1;
  const crowd = crowdOf(count);
  for (let unit = 0; unit < last; unit++) {
    crowd.place({ unit, x: ((unit % files) - 7 + (Math.floor(unit / files) % 2) / 2) * 1.25, z: Math.floor(unit / files) * 1.25, ...standing });
    crowd.keepSpace({ unit, space: 0.3 });
  }
  crowd.place({ unit: last, x: 0, z: -5, ...standing });
  crowd.go({ unit: last, x: 0, z: 9 });
  crowd.rush({ unit: last, pace });
  run(crowd, 5);
  const moved = Array.from({ length: last }, (_, unit) => Math.hypot(at(crowd, unit).x - ((unit % files) - 7 + (Math.floor(unit / files) % 2) / 2) * 1.25, at(crowd, unit).z - Math.floor(unit / files) * 1.25));
  return { z: at(crowd, last).z, x: at(crowd, last).x, furthest: Math.max(...moved), crowd, count };
}

test('someone who rushes breaks through a line that stops others', () => {
  const walker = breakThrough(1), runner = breakThrough(2);
  assert.ok(walker.z < 0, `the walker came to ${walker.z}`);
  assert.ok(runner.z > 5 && Math.abs(runner.x) < 3, `the runner came to ${runner.x}, ${runner.z}`);
  assert.ok(runner.furthest > 0.3 && runner.furthest < 1.5, `pushed someone ${runner.furthest} metres`);
  assert.ok(closestPair(runner.crowd, runner.count) > 0.85, 'and nobody ends up inside another');
});

test('a unit that is placed forgets shoves and rushes', () => {
  const crowd = crowdOf(1);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.rush({ unit: 0, pace: 2 });
  crowd.shove({ unit: 0, byX: 5, byZ: 0 });
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.step(DT);
  assert.deepEqual(at(crowd, 0), { x: 0, z: 0 });
  crowd.shove({ unit: 0, byX: 0.5, byZ: 0 });
  run(crowd, 2);
  assert.ok(Math.abs(at(crowd, 0).x - 0.5) < 0.05, `the next shove brings it to ${at(crowd, 0).x}`);
  crowd.go({ unit: 0, x: 0, z: 50 });
  run(crowd, 2);
  assert.ok(Math.abs((crowd.view.speed[0] ?? NaN) - 2) < 0.1);
});

test('whoever was waiting for others starts to rush at once', () => {
  const crowd = crowdOf(2);
  crowd.place({ unit: 0, x: 0, z: 0, ...standing });
  crowd.place({ unit: 1, x: 0, z: -4, ...standing });
  crowd.keepSpace({ unit: 1, space: 1 });
  crowd.go({ unit: 1, x: 0, z: 9 });
  run(crowd, 1);
  for (let i = 0; i < 300 && (crowd.view.speed[1] ?? 0) > 0.1; i++) crowd.step(DT);
  crowd.rush({ unit: 1, pace: 2 });
  run(crowd, 0.3);
  assert.ok((crowd.view.speed[1] ?? NaN) > 1, `${crowd.view.speed[1]} m/s`);
});

test('nobody steps aside for someone who walks the same way', () => {
  const crowd = crowdOf(2);
  for (const unit of [0, 1]) { crowd.place({ unit, x: 0, z: unit * 1.4, facingX: 0, facingZ: 1, speed: 2, radius: 0.5 }); crowd.go({ unit, x: 0, z: 40 + unit * 1.4 }); }
  let aside = 0;
  for (let i = 0; i < 6 / DT; i++) { crowd.step(DT); aside = Math.max(aside, Math.abs(at(crowd, 0).x)); }
  assert.ok(at(crowd, 0).z > 9 && aside < 0.3, `${aside} metres aside`);
});

test('three hundred units on one spot come apart, and nobody gets lost', () => {
  const crowd = crowdOf(300);
  for (let unit = 0; unit < 300; unit++) crowd.place({ unit, x: 0, z: 0, ...standing });
  run(crowd, 20);
  for (let unit = 0; unit < 300; unit++) assert.ok(Math.hypot(at(crowd, unit).x, at(crowd, unit).z) < 60);
  assert.ok(closestPair(crowd, 300) > 0.7, `closest pair is ${closestPair(crowd, 300)} apart`);
});

test('a step in a dense fight stays within budget', () => {
  const crowd = crowdOf(budget.units);
  const side = Math.ceil(Math.sqrt(budget.units));
  for (let unit = 0; unit < budget.units; unit++) {
    crowd.place({ unit, x: (unit % side) * 1.1, z: Math.floor(unit / side) * 1.1, ...standing });
    crowd.go({ unit, x: side / 2, z: side / 2 });
    if (unit % 20 === 0) crowd.rush({ unit, pace: 2 });
  }
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    for (let k = 0; k < 10; k++) crowd.shove({ unit: (i * 7 + k * 191) % budget.units, byX: 0.5, byZ: 0.2 });
    const start = performance.now();
    crowd.step(DT);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
