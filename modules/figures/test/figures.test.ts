import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import { createFigures } from '@barington/figures';
import type { Materials } from '@barington/materials';
import budget from '../budget.json' with { type: 'json' };

const steel = { colour: '#808080', team: false, shine: 0.5, grain: 'brushed', grainSize: 0.5, grainDepth: 0.5 } as const;
const materials: Materials = { steel, steelShaded: steel, steelDark: steel, mail: steel, brass: steel, leather: steel, leatherLight: steel, linen: steel, shadow: steel, team: steel, teamDark: steel, blade: steel, bladeGroove: steel };
const shape = { points: [0, 0, 0, 1, 0, 0, 0, 1, 0], bones: [0, 0, 0], materials: [0, 0, 0], light: [1, 1, 1], triangles: [0, 1, 2] };
const rig = { near: shape, middle: shape, far: shape, clips: [], poses: new Float32Array(12), boneCount: 1, walkSpeed: 1, swingLands: 0.5 };

/** Units on a line away from a camera that looks along -z. */
function setUp(distances: readonly number[]) {
  const count = distances.length;
  const alive = new Uint8Array(count).fill(1), zeros = new Float32Array(count);
  const x = new Float32Array(count), z = Float32Array.from(distances, (distance) => -distance);
  const figures = createFigures({ units: { end: count, alive }, places: { x, z, facingX: zeros, facingZ: new Float32Array(count).fill(1), speed: zeros }, poses: { from: zeros, to: zeros, mix: zeros }, teams: zeros, colours: ['#ff0000', '#0000ff'], rig, materials });
  const camera = new PerspectiveCamera(40, 1.5, 0.1, 1000);
  camera.position.y = 1;
  camera.updateMatrixWorld();
  const look = () => { figures.step(1 / 30); figures.update({ between: 1, camera, height: 1000 }); return figures.shown; };
  return { figures, alive, x, look };
}

test('the closer a unit is, the finer its version', () => {
  const { look } = setUp([4, 40, 400]);
  assert.deepEqual({ ...look() }, { near: 1, middle: 1, far: 1 });
});

test('leaves out units that are behind the camera or beside the picture', () => {
  const { x, look } = setUp([4, -4, 5]);
  x[2] = 60;
  assert.deepEqual({ ...look() }, { near: 1, middle: 0, far: 0 });
});

test('keeps a unit whose middle is just outside the picture', () => {
  const { x, look } = setUp([10]);
  x[0] = 10 * Math.tan(20 * Math.PI / 180) * 1.5 + 0.5;
  assert.equal(look().near + look().middle, 1);
});

test('leaves out units that are not alive', () => {
  const { alive, look } = setUp([4, 5]);
  alive[0] = 0;
  assert.equal(look().near, 1);
});

test('a frame stays within budget', () => {
  const { figures } = setUp(Array.from({ length: budget.units }, (_, i) => 2 + i / 10));
  const camera = new PerspectiveCamera(40, 1.5, 0.1, 1000);
  camera.updateMatrixWorld();
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    const start = performance.now();
    figures.step(1 / 30);
    figures.update({ between: 0.5, camera, height: 1000 });
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.frameMs, `${median.toFixed(4)} ms, budget is ${budget.frameMs} ms`);
});
