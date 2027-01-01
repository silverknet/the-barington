import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferGeometry, Mesh, type Camera, type Scene } from 'three';
import { createColourDesk } from '@barington/colour-desk';
import { styles, type Filter } from '@barington/style';

const shape = { points: [0, 0, 0, 1, 0, 0, 0, 1, 0], bones: [0, 0, 0], materials: [0, 0, 0], light: [1, 1, 1], triangles: [0, 1, 2] };
const rig = {
  near: shape, middle: shape, far: shape, boneCount: 1, walkSpeed: 1.2, runSpeed: 3.2, poses: new Float32Array(1000 * 12),
  clips: ['ready', 'walk', 'run', 'swing', 'thrust', 'bash', 'block', 'struck', 'taunt', 'fall'].map((name, i) => ({ name, rows: 30, repeats: i < 3, lands: 0, start: i * 100, seconds: 1 })),
};

function setUp(clipsOf = rig) {
  const filters: Filter[] = [], seen: { drawn: number; seconds: number; scene?: Scene; camera?: Camera } = { drawn: 0, seconds: 0 }, texts: string[] = [];
  const screen = { ready: Promise.resolve(), backend: 'webgpu' as const, aspect: 1.5, stats: { drawCalls: 3, triangles: 9 }, resize() {}, filter(look: Filter) { filters.push(look); }, draw(scene: Scene, camera: Camera, seconds: number) { seen.drawn++; seen.seconds += seconds; seen.scene = scene; seen.camera = camera; }, dispose() {} };
  const desk = createColourDesk({ screen, write: (text) => { texts.push(text); }, rig: clipsOf });
  const run = (frames: number) => { for (let i = 0; i < frames; i++) desk.frame(i * 20); };
  /** The teams of all knights in the latest picture. */
  const teams = () => {
    const found: number[] = [];
    seen.scene?.traverse((part) => {
      if (!(part instanceof Mesh) || !(part.geometry instanceof InstancedBufferGeometry) || !seen.camera || !part.layers.test(seen.camera.layers)) return;
      const { pose } = part.geometry.attributes;
      for (let i = 0; i < part.geometry.instanceCount; i++) found.push(Math.floor(pose?.getW(i) ?? -1));
    });
    return found;
  };
  return { desk, filters, seen, texts, run, teams };
}

test('draws once per frame, with the filter of the style, but everything in focus', () => {
  const { desk, filters, seen, texts, run } = setUp(), { palette, paintBox, filter } = styles.meadow;
  run(60);
  assert.deepEqual(desk.mix, { palette, paintBox });
  assert.equal(seen.drawn, 60);
  assert.ok(Math.abs(seen.seconds - 1.2) < 0.05, `${seen.seconds} seconds passed in the picture`);
  assert.deepEqual(filters, [{ ...filter, focus: { ...filter.focus, blur: 0 } }]);
  assert.ok(texts.length > 0);
});

test('equally many knights of every team are in the picture', () => {
  const { run, teams } = setUp();
  run(5);
  const counts = styles.meadow.palette.teams.map((_, team) => teams().filter((one) => one === team).length);
  assert.ok(Math.min(...counts) >= 3 && new Set(counts).size === 1, counts.join());
});

test('says which movement a model lacks', () => {
  assert.throws(() => setUp({ ...rig, clips: rig.clips.slice(1) }), /ready/);
});
