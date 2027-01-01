import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferAttribute, InstancedBufferGeometry, Material, Mesh } from 'three';
import { createParticles, type BurstCommand } from '@barington/particles';
import budget from '../budget.json' with { type: 'json' };

const effect = { colour: '#800000', glow: 0, size: 0.1, speed: 4, spread: 0.5, seconds: 5, stain: 0.3, grows: 0.1 };
const effects = { blood: effect, pool: effect, sparks: { ...effect, glow: 1, stain: 0 } };

function setUp(capacity: number) {
  const particles = createParticles({ effects, capacity });
  const meshes: Mesh[] = [];
  particles.object.traverse((part) => { if (part instanceof Mesh) meshes.push(part); });
  const [mesh] = meshes;
  assert.ok(mesh && meshes.length === 1, 'everything is one draw call');
  const { geometry } = mesh;
  assert.ok(geometry instanceof InstancedBufferGeometry);
  const lists = Object.values(geometry.attributes).filter((attribute) => attribute instanceof InstancedBufferAttribute);
  const burst = (count: number, command: Partial<BurstCommand> = {}) => particles.burst({ effect: 'blood', x: 1, y: 2, z: 3, towardsX: 1, towardsZ: 0, count, ...command });
  /** Every number of every particle that is drawn. */
  const shown = () => Array.from({ length: geometry.instanceCount }, (_, i) => lists.flatMap(({ array, itemSize }) => Array.from(array.slice(i * itemSize, (i + 1) * itemSize))));
  /** Which particles go to the graphics card since the last time, which takes them and clears the list. */
  const sent = () => lists.map((list) => {
    const which = new Set<number>();
    for (const { start, count } of list.updateRanges) for (let i = start; i < start + count; i++) which.add(Math.floor(i / list.itemSize));
    list.clearUpdateRanges();
    return [...which].sort((a, b) => a - b);
  });
  return { particles, mesh, geometry, lists, burst, shown, sent };
}

test('draws nothing until something bursts', () => {
  const { particles, geometry, burst } = setUp(100);
  particles.step(0.1);
  assert.equal(geometry.instanceCount, 0);
  burst(7);
  burst(5, { effect: 'sparks' });
  particles.step(0.1);
  assert.equal(geometry.instanceCount, 12);
});

test('never shows more than there is room for, and makes room by replacing the oldest', () => {
  const { particles, burst, shown } = setUp(100);
  burst(60);
  particles.step(0.1);
  const before = shown();
  burst(50, { x: -9 });
  particles.step(0.1);
  const after = shown();
  assert.equal(after.length, 100);
  assert.deepEqual(after.slice(10, 60), before.slice(10));
  assert.equal(after.filter((numbers) => numbers.includes(-9)).length, 50);
});

test('a burst that is bigger than all the room fills it, and the next one still works', () => {
  const { particles, burst, shown, sent } = setUp(20);
  burst(75);
  particles.step(0.1);
  assert.equal(shown().length, 20);
  for (const which of sent()) assert.deepEqual(which, Array.from({ length: 20 }, (_, i) => i));
  burst(5, { x: -9 });
  particles.step(0.1);
  assert.equal(shown().filter((numbers) => numbers.includes(-9)).length, 5);
});

test('only what is new goes to the graphics card', () => {
  const { particles, lists, burst, sent } = setUp(100);
  const versions = () => lists.map(({ version }) => version);
  burst(90);
  particles.step(0.1);
  for (const which of sent()) assert.deepEqual(which, Array.from({ length: 90 }, (_, i) => i));
  const before = versions();
  particles.step(0.1);
  assert.deepEqual(versions(), before);
  for (const which of sent()) assert.deepEqual(which, []);
  burst(15);
  particles.step(0.1);
  assert.ok(versions().every((version, i) => version > (before[i] ?? NaN)));
  for (const which of sent()) assert.deepEqual(which, [0, 1, 2, 3, 4, ...Array.from({ length: 10 }, (_, i) => 90 + i)]);
});

test('what the graphics card did not take yet is not forgotten', () => {
  const { particles, burst, sent } = setUp(100);
  burst(3);
  particles.step(0.1);
  burst(3);
  particles.step(0.1);
  particles.step(0.1);
  for (const which of sent()) assert.deepEqual(which, [0, 1, 2, 3, 4, 5]);
});

test('no two are alike', () => {
  const { particles, burst, shown } = setUp(400);
  burst(100);
  burst(100);
  particles.step(0.1);
  assert.equal(new Set(shown().map((numbers) => numbers.join())).size, 200);
});

test('lies in the shade like the ground it lies on, but casts none', () => {
  const { mesh } = setUp(10);
  assert.ok(mesh.receiveShadow && !mesh.castShadow);
});

test('the clear corners of one do not hide another behind it', () => {
  const { material } = setUp(10).mesh;
  assert.ok(material instanceof Material && material.transparent && !material.depthWrite);
});

test('three.js does not hide particles by guessing where they are', () => {
  assert.equal(setUp(10).mesh.frustumCulled, false);
});

test('frees what it used', () => {
  const { particles, mesh, geometry } = setUp(10), freed: string[] = [];
  geometry.addEventListener('dispose', () => freed.push('geometry'));
  assert.ok(mesh.material instanceof Material);
  mesh.material.addEventListener('dispose', () => freed.push('material'));
  particles.dispose();
  assert.deepEqual(freed.sort(), ['geometry', 'material']);
});

test('a step full of bursts stays within budget', () => {
  const { particles, lists, burst } = setUp(budget.capacity);
  const times: number[] = [];
  for (let i = 0; i < 1200; i++) {
    const start = performance.now();
    for (let k = 0; k < budget.bursts; k++) burst(budget.count);
    particles.step(1 / 30);
    times.push(performance.now() - start);
    for (const list of lists) list.clearUpdateRanges();
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.stepMs, `${median.toFixed(4)} ms, budget is ${budget.stepMs} ms`);
});
