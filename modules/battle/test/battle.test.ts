import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PerspectiveCamera, type Camera, type Scene } from 'three';
import { createBattle } from '@barington/battle';
import type { Filter } from '@barington/style';
import budget from '../budget.json' with { type: 'json' };

const shape = { points: [0, 0, 0, 1, 0, 0, 0, 1, 0], bones: [0, 0, 0], materials: [0, 0, 0], light: [1, 1, 1], triangles: [0, 1, 2] };
const clips = [['ready', 90, true, 0], ['walk', 24, true, 0], ['run', 18, true, 0], ['swing', 31, false, 0.5], ['thrust', 28, false, 0.44], ['bash', 29, false, 0.42], ['block', 25, false, 0], ['struck', 16, false, 0], ['taunt', 61, false, 0], ['fall', 46, false, 0]] as const;
const rig = {
  near: shape, middle: shape, far: shape, boneCount: 1, walkSpeed: 1.2, runSpeed: 3.2, poses: new Float32Array(1000 * 12),
  clips: clips.map(([name, rows, repeats, lands], i) => ({ name, rows, repeats, lands, start: i * 100, seconds: rows / 30 })),
};

function setUp(unitCount: number, clipsOf = rig) {
  const filters: Filter[] = [], calls: { drawn: number; seconds: number; scene?: Scene; camera?: Camera; readonly filters: Filter[] } = { drawn: 0, seconds: 0, filters };
  const texts: string[] = [];
  const screen = { ready: Promise.resolve(), backend: 'webgpu' as const, aspect: 2, stats: { drawCalls: 3, triangles: 9 }, resize() {}, filter(look: Filter) { calls.filters.push(look); }, draw(scene: Scene, camera: Camera, seconds: number) { calls.drawn++; calls.seconds += seconds; calls.scene = scene; calls.camera = camera; }, dispose() {} };
  const battle = createBattle({ screen, write: (text) => { texts.push(text); }, rig: clipsOf, unitCount });
  let now = 0;
  const run = (seconds: number) => { for (const end = now + seconds * 1000; now < end; now += 1000 / 30) battle.frame(now); };
  /** Living units in the latest numbers. */
  const standing = () => Number(/([\d,]+) units/.exec(texts.at(-1) ?? '')?.[1]?.replace(',', ''));
  /** Knights in the latest picture, or among the things that only cast shadows, and every number that differs per knight. */
  const figures = (onlyShadows = false) => listsOf((geometry, hidden) => isKnight(geometry) && hidden === onlyShadows);
  /** The same for blood and sparks, which are squares. */
  const particles = () => listsOf(({ attributes }) => attributes['position']?.count === 4);
  const isKnight = ({ attributes }: InstancedBufferGeometry) => attributes['position']?.count === shape.bones.length;
  const listsOf = (counts: (geometry: InstancedBufferGeometry, hidden: boolean) => boolean) => {
    let count = 0;
    const lists: number[][] = [];
    calls.scene?.traverse((part) => {
      if (!(part instanceof Mesh) || !(part.geometry instanceof InstancedBufferGeometry) || !calls.camera || !counts(part.geometry, !part.layers.test(calls.camera.layers))) return;
      const { instanceCount, attributes } = part.geometry;
      count += instanceCount;
      for (const attribute of Object.values(attributes)) if (attribute instanceof InstancedBufferAttribute) lists.push(Array.from(attribute.array.slice(0, instanceCount * attribute.itemSize)));
    });
    return { count, lists };
  };
  return { battle, calls, run, standing, figures, particles, screen };
}

test('draws once per frame and shows how many units there are', () => {
  const { calls, run, standing } = setUp(40);
  run(1);
  assert.ok(calls.drawn >= 30 && calls.drawn <= 31);
  assert.ok(Math.abs(calls.seconds - 1) < 0.05, `${calls.seconds} seconds passed in the picture`);
  assert.equal(standing(), 40);
});

test('two armies meet and fight until one is gone', () => {
  const { battle, run, standing } = setUp(40);
  assert.deepEqual(Array.from(battle.standing), [20, 20]);
  run(240);
  const left = Array.from(battle.standing);
  assert.ok(left.includes(0) && Math.max(...left) > 0, `${left.join(' against ')} left`);
  assert.ok(standing() > 0 && standing() <= 20, `${standing()} left`);
});

test('every knight is in the picture and has a shadow, and moves', () => {
  const { run, figures } = setUp(40);
  run(0.1);
  assert.deepEqual([figures().count, figures(true).count], [40, 40]);
  const before = figures().lists.filter((list) => list.length > 0);
  run(1);
  const after = figures().lists.filter((list) => list.length > 0);
  assert.ok(before.length > 1 && before.length === after.length);
  // Places and poses change. The third list of each version, what a knight looks like, never does.
  assert.equal(before.filter((list, i) => list.join() !== after[i]?.join()).length, (before.length * 2) / 3);
});

test('a fallen knight still lies there, but no longer counts', () => {
  const { battle, run, figures } = setUp(40);
  let most = 0;
  for (let i = 0; i < 40; i++) { run(1); most = Math.max(most, figures().count - Array.from(battle.standing).reduce((sum, count) => sum + count)); }
  assert.ok(most > 0);
});

test('blood flies from the knights that are hit, and never from nowhere', () => {
  const { run, figures, particles } = setUp(40);
  run(1);
  assert.equal(particles().count, 0);
  let before = 0;
  for (let i = 0; i < 300; i++) {
    run(0.1);
    // The first list of each version is where the knights stand.
    const places = figures().lists.filter((_, i) => i % 3 === 0).flat(), { count, lists: [starts = []] } = particles();
    for (let k = before; k < count; k++) {
      const x = starts[k * 4] ?? NaN, height = starts[k * 4 + 1] ?? NaN, z = starts[k * 4 + 2] ?? NaN;
      assert.ok(height > 0 && height < 2, `begins ${height} metres high`);
      assert.ok(places.some((place, at) => at % 4 === 0 && Math.hypot(place - x, (places[at + 1] ?? NaN) - z) < 1.5), `begins at ${x}, ${z}, where nobody stands`);
    }
    before = count;
  }
  assert.ok(before > 200, `${before} in total`);
});

test('shields throw sparks, worse hits bleed more, and only the fallen leave a pool', () => {
  const { battle, run, particles } = setUp(40);
  run(45);
  const fallen = 40 - Array.from(battle.standing).reduce((sum, count) => sum + count);
  const { count, lists: [starts = [], flights = []] } = particles();
  /** How many of an effect began at the same place, for every place. Effects are numbered in the order of their list. */
  const burstsOf = (effect: number) => {
    const bursts = new Map<string, number>();
    for (let k = 0; k < count; k++) if (Math.floor(flights[k * 4 + 3] ?? NaN) === effect) { const place = starts.slice(k * 4, k * 4 + 4).join(); bursts.set(place, (bursts.get(place) ?? 0) + 1); }
    return [...bursts.values()];
  };
  const [blood, pools, sparks] = [burstsOf(0), burstsOf(1), burstsOf(2)];
  assert.ok(fallen > 10);
  assert.equal(pools.length, fallen);
  assert.ok(new Set(blood).size > 5 && Math.max(...blood) > 2 * Math.min(...blood), `bursts of ${[...new Set(blood)].join()}`);
  assert.ok(sparks.length > 5 && sparks.length < blood.length / 3, `${sparks.length} sparks, ${blood.length} times blood`);
});

test('frees everything that it drew', () => {
  const { battle, calls, run } = setUp(4);
  run(0.1);
  const waiting = new Set<number>();
  calls.scene?.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const { id, geometry } = part;
    waiting.add(id);
    geometry.addEventListener('dispose', () => waiting.delete(id));
  });
  assert.ok(waiting.size > 2);
  battle.dispose();
  assert.equal(waiting.size, 0);
});

test('there is a floor under everybody, far beyond the armies', () => {
  const { calls, run } = setUp(200);
  run(0.1);
  const floors: number[] = [];
  calls.scene?.traverse((part) => {
    if (!(part instanceof Mesh) || part.geometry instanceof InstancedBufferGeometry) return;
    part.geometry.computeBoundingBox();
    const { min, max } = part.geometry.boundingBox ?? {};
    if (min && max && min.y === 0 && max.y === 0) floors.push(Math.min(-min.x, -min.z, max.x, max.z));
  });
  assert.equal(floors.length, 1);
  assert.ok((floors[0] ?? NaN) > 500, `${floors[0]} metres`);
});

test('the picture gets its filter before anything is drawn', () => {
  const { calls } = setUp(4);
  assert.equal(calls.drawn, 0);
  assert.equal(calls.filters.length, 1);
});

test('the picture follows the shape of the window', () => {
  const { run, screen, calls } = setUp(4);
  run(0.1);
  screen.aspect = 0.5;
  run(0.1);
  assert.ok(calls.camera instanceof PerspectiveCamera);
  assert.equal(calls.camera.aspect, 0.5);
});

test('says which movement is missing', () => {
  for (const [missing] of clips) assert.throws(() => setUp(4, { ...rig, clips: rig.clips.filter(({ name }) => name !== missing) }), new RegExp(missing));
});

test('after a long pause it does not try to catch up forever, and stays within budget', () => {
  const { battle, calls } = setUp(2000);
  battle.frame(0);
  const start = performance.now();
  battle.frame(3_600_000);
  assert.ok(performance.now() - start < 100);
  assert.equal(calls.drawn, 2);
});

test('a frame in the thick of the fight, without the graphics card, stays within budget', () => {
  const { battle } = setUp(budget.units);
  const times: number[] = [];
  for (let i = 0; i < 1200; i++) {
    const start = performance.now();
    battle.frame(i * (1000 / 60));
    if (i >= 600) times.push(performance.now() - start);
  }
  const middle = times.reduce((sum, time) => sum + time, 0) / times.length;
  assert.ok(middle < budget.frameMs, `${middle.toFixed(4)} ms, budget is ${budget.frameMs} ms`);
});
