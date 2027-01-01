import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, InstancedBufferGeometry, Material, Mesh, PerspectiveCamera } from 'three';
import { createMeadow } from '@barington/meadow';
import budget from '../budget.json' with { type: 'json' };

const palette = { sky: '#a0c0e0', ground: '#608040', sun: '#ffffff', shade: '#8090a0', teams: ['#ff0000', '#0000ff'] };

function setUp(ground = palette.ground) {
  const meadow = createMeadow({ palette: { ...palette, ground }, reach: budget.reach });
  const meshes: Mesh[] = [];
  meadow.object.traverse((part) => { if (part instanceof Mesh) meshes.push(part); });
  const [floor, grass] = [false, true].map((many) => meshes.find(({ geometry }) => geometry instanceof InstancedBufferGeometry === many));
  assert.ok(floor && grass);
  /** Every triangle of the floor, as its three corners in a list of this attribute. */
  const triangles = (name: string) => {
    const list = Array.from(floor.geometry.getAttribute(name).array);
    return Array.from({ length: list.length / 9 }, (_, i) => [0, 3, 6].map((corner) => list.slice(i * 9 + corner, i * 9 + corner + 3)));
  };
  return { meadow, meshes, floor, grass, triangles };
}

/** Twice the area of a triangle seen from above. Below zero when it faces down. */
const areaOf = (corners: readonly (readonly number[])[]) => {
  const [[ax = NaN, , az = NaN] = [], [bx = NaN, , bz = NaN] = [], [cx = NaN, , cz = NaN] = []] = corners;
  return (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
};

test('the floor is flat, so that units stand on it', () => {
  assert.ok(setUp().triangles('position').flat().every(([, y]) => y === 0));
});

test('the floor has no holes and nothing lies double, as far as anyone can see', () => {
  const areas = setUp().triangles('position').map(areaOf);
  assert.ok(areas.every((area) => area > 0), 'a triangle is upside down');
  const metres = Math.sqrt(areas.reduce((sum, area) => sum + area, 0) / 2);
  const places = setUp().triangles('position').flat(), [west, east] = [Math.min, Math.max].map((pick) => places.reduce((best, [x = NaN]) => pick(best, x), 0));
  assert.ok(west !== undefined && east !== undefined && west < -1000 && east > 1000);
  assert.ok(Math.abs(metres / (east - west) - 1) < 0.05, `${metres} metres of floor between ${west} and ${east}`);
});

test('every triangle is one flat tone, and no two around it are quite the same', () => {
  const { triangles } = setUp(), [colours, normals] = [triangles('color'), triangles('normal')];
  for (const corners of [...colours, ...normals]) assert.equal(new Set(corners.map((corner) => corner.join())).size, 1);
  assert.ok(new Set(colours.map(([first]) => first?.join())).size > colours.length * 0.9);
  // They only seem to tilt a little. Steeper ones would look like holes.
  const ups = normals.map(([first]) => first?.[1] ?? NaN);
  assert.ok(ups.every((up) => up > 0.9) && Math.min(...ups) < 0.995);
});

test('triangles are about as big as a knight is tall where the action is, and bigger far away', () => {
  const near: number[] = [], far: number[] = [];
  for (const corners of setUp().triangles('position')) {
    const away = Math.hypot(corners[0]?.[0] ?? NaN, corners[0]?.[2] ?? NaN), across = Math.sqrt(areaOf(corners));
    if (away < budget.reach) near.push(across);
    if (away > 600) far.push(across);
  }
  const usual = (list: readonly number[]) => list.toSorted((a, b) => a - b)[list.length >> 1] ?? NaN;
  assert.ok(usual(near) > 1.5 && usual(near) < 3.5, `${usual(near)} metres`);
  assert.ok(usual(far) > 20, `${usual(far)} metres`);
});

test('the palette decides the colour', () => {
  for (const [ground, strongest] of [['#609040', 1], ['#4060b0', 2]] as const) {
    const sums = [0, 1, 2].map((channel) => setUp(ground).triangles('color').reduce((sum, [first]) => sum + (first?.[channel] ?? NaN), 0));
    assert.equal(sums.indexOf(Math.max(...sums)), strongest, `${ground} became ${new Color(...sums).getHexString()}`);
  }
});

test('lies in the shade of what stands on it, but casts none', () => {
  assert.ok(setUp().meshes.every(({ receiveShadow, castShadow }) => receiveShadow && !castShadow));
});

test('three.js does not hide the grass by guessing where it is', () => {
  assert.equal(setUp().grass.frustumCulled, false);
});

test('frees what it used', () => {
  const { meadow, meshes } = setUp();
  let left = meshes.length * 2;
  for (const { geometry, material } of meshes) {
    assert.ok(material instanceof Material);
    geometry.addEventListener('dispose', () => left--);
    material.addEventListener('dispose', () => left--);
  }
  meadow.dispose();
  assert.equal(left, 0);
});

test('what it draws and what a frame costs stays within budget', () => {
  const { meadow, meshes } = setUp();
  const triangles = meshes.reduce((sum, { geometry }) => sum + ((geometry.index?.count ?? geometry.getAttribute('position').count) / 3) * (geometry instanceof InstancedBufferGeometry ? geometry.instanceCount : 1), 0);
  assert.ok(meshes.length <= budget.drawCalls && triangles <= budget.triangles, `${meshes.length} draw calls and ${triangles} triangles`);
  const camera = new PerspectiveCamera(), start = performance.now();
  camera.position.set(0, 10, 10);
  for (let i = 0; i < 1000; i++) meadow.update(camera);
  const each = (performance.now() - start) / 1000;
  assert.ok(each < budget.updateMs, `${each.toFixed(4)} ms, budget is ${budget.updateMs} ms`);
});
