import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferGeometry, Mesh, type Camera, type Scene } from 'three';
import { createCharacterDesk } from '@barington/character-desk';
import { styles, type Filter } from '@barington/style';

/** A model of one triangle. The number of its points tells models apart. */
function rigOf(points: number, names = ['ready', 'walk', 'swing']) {
  const many = (value: number) => Array.from({ length: points }, () => value);
  const shape = { points: many(0).flatMap(() => [0, 1, 0]), bones: many(0), materials: many(0), light: many(1), triangles: [0, 1, 2] };
  return {
    near: shape, middle: shape, far: shape, boneCount: 1, walkSpeed: 1.2, runSpeed: 3.2, poses: new Float32Array(1000 * 12),
    clips: names.map((name, i) => ({ name, rows: 30, repeats: i < 2, lands: 0, start: i * 100, seconds: 1 })),
  };
}

function setUp() {
  const filters: Filter[] = [], texts: string[] = [], seen: { drawn: number; seconds: number; scene?: Scene; camera?: Camera } = { drawn: 0, seconds: 0 };
  const screen = { ready: Promise.resolve(), backend: 'webgpu' as const, aspect: 1, stats: { drawCalls: 3, triangles: 9 }, resize() {}, filter(look: Filter) { filters.push(look); }, draw(scene: Scene, camera: Camera, seconds: number) { seen.drawn++; seen.seconds += seconds; seen.scene = scene; seen.camera = camera; }, dispose() {} };
  const desk = createCharacterDesk({ screen, write: (text) => { texts.push(text); }, rig: rigOf(3) });
  let now = 0;
  const run = (frames: number) => { for (let i = 0; i < frames; i++) desk.frame(now += 20); };
  /** The number of points of every figure in the latest picture, or of those that only cast shadows, and the first row of their pose. */
  const figures = (onlyShadows = false) => {
    const found: { points: number; row: number }[] = [];
    seen.scene?.traverseVisible((part) => {
      if (!(part instanceof Mesh) || !(part.geometry instanceof InstancedBufferGeometry) || !seen.camera || part.layers.test(seen.camera.layers) === onlyShadows) return;
      for (let i = 0; i < part.geometry.instanceCount; i++) found.push({ points: part.geometry.attributes['position']?.count ?? NaN, row: part.geometry.attributes['pose']?.getX(i) ?? NaN });
    });
    return found;
  };
  const points = (onlyShadows = false) => figures(onlyShadows).map((figure) => figure.points);
  return { desk, filters, texts, seen, run, figures, points };
}

test('draws one character with its shadow once per frame, with all effects of the game', () => {
  const { filters, seen, texts, run, points } = setUp();
  run(60);
  assert.deepEqual([points(), points(true)], [[3], [3]]);
  assert.equal(seen.drawn, 60);
  assert.ok(Math.abs(seen.seconds - 1.18) < 0.05, `${seen.seconds} seconds passed in the picture`);
  assert.deepEqual(filters, [styles.meadow.filter]);
  assert.ok(texts.length > 0);
});

test('says which version of the model is in the picture', () => {
  const { desk, texts, run } = setUp();
  desk.look({ metres: 4 });
  run(60);
  assert.match(texts.at(-1) ?? '', /near/);
  desk.look({ metres: 150 });
  run(60);
  assert.match(texts.at(-1) ?? '', /far/);
});

test('plays a movement, and the same numbers give the same picture again', () => {
  const { desk, run, figures, seen } = setUp(), other = setUp();
  desk.play({ movement: 'swing', moment: 0.2, pace: 0.5 });
  desk.look({ turn: 40, metres: 7 });
  run(10);
  assert.ok(desk.now.moment > 0.2);
  desk.play({ pace: 0 });
  run(1);
  const { now } = desk;
  other.desk.play(now);
  other.desk.look(now);
  other.run(1);
  assert.deepEqual([other.desk.now, other.figures(), other.seen.camera?.position.toArray()], [now, figures(), seen.camera?.position.toArray()]);
  assert.ok((figures()[0]?.row ?? 0) >= 206);
});

test('a new build takes the place of the old one, in the same moment and seen from the same side', () => {
  const { desk, run, points } = setUp();
  desk.play({ movement: 'swing', moment: 0.4, pace: 0 });
  desk.look({ turn: 120, height: 5, metres: 3, aim: 1.5 });
  run(2);
  const { now } = desk;
  desk.replace(rigOf(4));
  run(2);
  assert.deepEqual(desk.now, now);
  assert.deepEqual([points(), points(true)], [[4], [4]]);
});

test('shows the build from before, and the newest again', () => {
  const { desk, run, points } = setUp();
  desk.before(true);
  run(1);
  assert.deepEqual(points(), [3]);
  desk.replace(rigOf(4));
  desk.before(true);
  run(1);
  assert.deepEqual([points(), points(true)], [[3], [3]]);
  desk.before(false);
  run(1);
  assert.deepEqual(points(), [4]);
  desk.before(true);
  desk.replace(rigOf(5));
  run(1);
  assert.deepEqual(points(), [5], 'a new build is always shown');
  desk.before(true);
  run(1);
  assert.deepEqual(points(), [4]);
});

test('keeps only two builds, and frees everything in the end', () => {
  const { desk, run, seen } = setUp(), freed: number[] = [], known = new Set<number>();
  const watch = () => seen.scene?.traverse((part) => {
    if (!(part instanceof Mesh) || known.has(part.geometry.id)) return;
    known.add(part.geometry.id);
    part.geometry.addEventListener('dispose', () => freed.push(part.geometry.attributes['position']?.count ?? NaN));
  });
  for (const points of [4, 5]) { run(1); watch(); desk.replace(rigOf(points)); }
  run(1); watch();
  assert.ok(freed.length > 0 && freed.every((points) => points === 3), freed.join());
  desk.dispose();
  assert.equal(freed.length, known.size);
});
