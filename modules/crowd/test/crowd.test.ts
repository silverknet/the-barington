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

test('a step in a dense fight stays within budget', () => {
  const crowd = crowdOf(budget.units);
  const side = Math.ceil(Math.sqrt(budget.units));
  for (let unit = 0; unit < budget.units; unit++) {
    crowd.place({ unit, x: (unit % side) * 1.1, z: Math.floor(unit / side) * 1.1, ...standing });
    crowd.go({ unit, x: side / 2, z: side / 2 });
  }
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const start = performance.now();
    crowd.step(DT);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
