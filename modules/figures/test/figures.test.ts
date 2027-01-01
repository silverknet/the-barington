import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PerspectiveCamera, type Object3D } from 'three';
import { createFigures } from '@barington/figures';
import type { Materials } from '@barington/materials';
import budget from '../budget.json' with { type: 'json' };

const steel = { colour: '#808080', team: false, shine: 0.5, grain: 'brushed', grainSize: 0.5, grainDepth: 0.5 } as const;
const materials: Materials = { steel, steelShaded: steel, steelDark: steel, mail: steel, brass: steel, leather: steel, leatherLight: steel, linen: steel, shadow: steel, team: steel, teamDark: steel, blade: steel, bladeGroove: steel };
const paintBox = { paints: { steel: '#808080', brass: '#808080', leather: '#808080', linen: '#808080', ink: '#808080' }, leaning: { dark: '#000080', light: '#808000', strength: 0 } };
const shape = { points: [0, 0, 0, 1, 0, 0, 0, 1, 0], bones: [0, 0, 0], materials: [0, 0, 0], light: [0.25, 0.5, 0.75], triangles: [0, 1, 2] };
const rig = { near: shape, middle: shape, far: shape, clips: [], poses: new Float32Array(12), boneCount: 1, walkSpeed: 1, runSpeed: 3 };

/** Units on a line away from a camera that looks along -z. */
function setUp(distances: readonly number[]) {
  const count = distances.length;
  const alive = new Uint8Array(count).fill(1), zeros = new Float32Array(count);
  const x = new Float32Array(count), z = Float32Array.from(distances, (distance) => -distance);
  const facingX = new Float32Array(count), facingZ = new Float32Array(count).fill(1), from = new Float32Array(count), to = new Float32Array(count), mix = new Float32Array(count), teams = new Uint8Array(count);
  const figures = createFigures({ units: { end: count, alive }, places: { x, z, facingX, facingZ, speed: zeros, ahead: zeros }, poses: { from, to, mix }, teams, palette: { sky: '#a0c0e0', ground: '#608040', teams: ['#ff0000', '#0000ff'] }, paintBox, light: { sun: '#ffffff', sunStrength: 3, above: '#a0c0e0', below: '#8090a0', ambientStrength: 1.7 }, rig, materials });
  const camera = new PerspectiveCamera(40, 1.5, 0.1, 1000);
  camera.position.y = 1;
  camera.updateMatrixWorld();
  const draw = (between = 1) => figures.update({ between, camera, height: 1000 });
  const look = () => { figures.step(1 / 30); draw(); return figures.shown; };
  return { figures, alive, x, z, facingX, facingZ, from, to, mix, teams, draw, look };
}

const meshesIn = (object: Object3D) => {
  const meshes: Mesh[] = [];
  object.traverse((part) => { if (part instanceof Mesh) meshes.push(part); });
  return meshes;
};

/** What the graphics card gets: one list per drawn unit, with its place, direction, two poses, mix and team. */
function sent(object: Object3D) {
  const units: number[][] = [];
  for (const { geometry } of meshesIn(object)) {
    assert.ok(geometry instanceof InstancedBufferGeometry);
    const lists = Object.values(geometry.attributes).filter((attribute) => attribute instanceof InstancedBufferAttribute);
    for (let i = 0; i < geometry.instanceCount; i++) {
      for (const { updateRanges, itemSize } of lists) assert.ok(updateRanges.some(({ start, count }) => start <= i * itemSize && start + count >= (i + 1) * itemSize), `unit ${i} is not sent`);
      units.push(lists.flatMap(({ array, itemSize }) => Array.from(array.slice(i * itemSize, (i + 1) * itemSize))));
    }
  }
  return units;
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

test('counts again in every frame', () => {
  const { look, figures } = setUp([4, 40, 400]);
  look();
  assert.deepEqual({ ...look() }, { near: 1, middle: 1, far: 1 });
  assert.equal(sent(figures.object).length, 3);
  assert.equal(sent(figures.shadows).length, 3);
});

test('hands place, direction, pose, team and an own look to the graphics card', () => {
  const { figures, x, facingX, facingZ, from, to, mix, teams, look } = setUp([4]);
  [x[0], facingX[0], facingZ[0], from[0], to[0], mix[0], teams[0]] = [0.5, -1, 0, 3, 4, 0.25, 1];
  look();
  const [unit = []] = sent(figures.object);
  assert.deepEqual(unit.slice(0, 8), [0.5, -4, -1, 0, 3, 4, 0.25, 1]);
  assert.deepEqual(sent(figures.shadows), [unit]);
});

test('every unit looks a bit different, and keeps its look', () => {
  const { figures, look } = setUp([4, 5, 6, 7]);
  look();
  const looks = sent(figures.object).map((unit) => unit[8]);
  assert.equal(new Set(looks).size, 4);
  assert.ok(looks.every((own) => own !== undefined && own >= 0 && own <= 1));
  look();
  assert.deepEqual(sent(figures.object).map((unit) => unit[8]), looks);
});

test('sends the new numbers in every frame', () => {
  const { figures, look } = setUp([4]);
  const versions = () => meshesIn(figures.object).flatMap(({ geometry }) => Object.values(geometry.attributes).filter((attribute) => attribute instanceof InstancedBufferAttribute).map(({ version }) => version));
  look();
  const before = versions();
  look();
  assert.equal(versions().filter((version, i) => version > (before[i] ?? NaN)).length, 3);
});

test('draws between the last two steps', () => {
  const { figures, x, draw, look } = setUp([4]);
  look();
  x[0] = 1;
  figures.step(1 / 30);
  draw(0.25);
  assert.equal(sent(figures.object)[0]?.[0], 0.25);
});

test('a unit that dies between two steps is gone at once, and its number starts at a new place', () => {
  const { figures, alive, x, draw, look } = setUp([4]);
  look();
  alive[0] = 0;
  draw();
  assert.equal(figures.shown.near, 0);
  figures.step(1 / 30);
  alive[0] = 1;
  x[0] = 1;
  figures.step(1 / 30);
  draw(0);
  assert.equal(sent(figures.object)[0]?.[0], 1);
});

test('only the simple version casts shadows, also from just outside the picture', () => {
  const { figures, x, look } = setUp([10, 10, 10]);
  const edge = 10 * Math.tan(20 * Math.PI / 180) * 1.5;
  [x[1], x[2]] = [edge + 4, edge + 40];
  look();
  assert.equal(sent(figures.object).length, 1);
  assert.equal(sent(figures.shadows).length, 2);
  assert.ok(meshesIn(figures.object).every(({ castShadow, receiveShadow }) => !castShadow && receiveShadow));
  assert.ok(meshesIn(figures.shadows).every(({ castShadow }) => castShadow));
});

test('three.js does not hide figures by guessing where they are', () => {
  const { figures } = setUp([4]);
  for (const mesh of [...meshesIn(figures.object), ...meshesIn(figures.shadows)]) assert.equal(mesh.frustumCulled, false);
});

test('keeps the light that Blender worked out', () => {
  const { figures } = setUp([4]);
  for (const { geometry } of meshesIn(figures.object)) {
    const numbers = Object.values(geometry.attributes).flatMap(({ array }) => Array.from(array));
    assert.ok([0.25, 0.5, 0.75].every((light) => numbers.includes(light)));
  }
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
