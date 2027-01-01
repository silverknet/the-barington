import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, InstancedMesh, Matrix4, PerspectiveCamera, Vector3, type Camera, type Scene } from 'three';
import { createRender } from '@barington/render';
import budget from '../budget.json' with { type: 'json' };

const palette = { sky: '#000001', ground: '#000002', teams: ['#ff0000', '#0000ff'] };
const light = { sun: '#ffffff', sunStrength: 3, above: '#000001', below: '#000003', ambientStrength: 1.6 };

/** A screen that remembers what it was asked to draw. */
function fakeScreen() {
  const drawn: { scene: Scene; camera: Camera }[] = [];
  return { drawn, ready: Promise.resolve(), backend: 'webgl' as const, aspect: 2, stats: { drawCalls: 0, triangles: 0 }, resize() {}, filter() {}, draw(scene: Scene, camera: Camera) { drawn.push({ scene, camera }); }, dispose() {} };
}

function unitsIn(scene: Scene | undefined): InstancedMesh {
  const found = scene?.children.find((child) => child instanceof InstancedMesh);
  assert.ok(found instanceof InstancedMesh, 'the scene has one mesh for all units');
  return found;
}

function matrixOf(mesh: InstancedMesh, unit: number): Matrix4 {
  const matrix = new Matrix4();
  mesh.getMatrixAt(unit, matrix);
  return matrix;
}

test('shows a unit between its last two positions', () => {
  const screen = fakeScreen();
  const x = [10];
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x, z: [4] }, screen, palette, light });
  render.step(1);
  x[0] = 20;
  render.step(1);
  render.draw(0.25);
  const at = new Vector3().setFromMatrixPosition(matrixOf(unitsIn(screen.drawn[0]?.scene), 0));
  assert.deepEqual([at.x, at.z], [12.5, 4]);
});

test('a new unit appears in place instead of sliding in from the centre', () => {
  const screen = fakeScreen();
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x: [10], z: [4] }, screen, palette, light });
  render.step(1);
  render.draw(0);
  const at = new Vector3().setFromMatrixPosition(matrixOf(unitsIn(screen.drawn[0]?.scene), 0));
  assert.deepEqual([at.x, at.z], [10, 4]);
});

test('a unit faces the way it walks', () => {
  const screen = fakeScreen();
  const x = [0];
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x, z: [0] }, screen, palette, light });
  for (let i = 0; i < 120; i++) { x[0] = i * 0.05; render.step(1 / 60); }
  render.draw(1);
  const forward = new Vector3(0, 0, 1).transformDirection(matrixOf(unitsIn(screen.drawn[0]?.scene), 0));
  assert.ok(forward.x > 0.99, `faces ${forward.toArray().join(', ')}`);
});

test('a unit that turns straight around does not walk backwards', () => {
  const screen = fakeScreen();
  const x = [0];
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x, z: [0] }, screen, palette, light });
  for (let i = 1; i <= 60; i++) { x[0] = i * 0.05; render.step(1 / 60); }
  for (let i = 1; i <= 30; i++) { x[0] = 3 - i * 0.05; render.step(1 / 60); }
  render.draw(1);
  const forward = new Vector3(0, 0, 1).transformDirection(matrixOf(unitsIn(screen.drawn[0]?.scene), 0));
  assert.ok(forward.x < -0.99, `faces ${forward.toArray().join(', ')}`);
});

test('hides dead units and draws all units with one mesh', () => {
  const screen = fakeScreen();
  const render = createRender({ units: { end: 3, alive: [1, 0, 1] }, positions: { x: [1, 2, 3], z: [0, 0, 0] }, screen, palette, light });
  render.step(1);
  render.draw(1);
  const mesh = unitsIn(screen.drawn[0]?.scene);
  assert.equal(mesh.count, 3);
  assert.deepEqual([0, 1, 2].map((unit) => matrixOf(mesh, unit).determinant() > 0), [true, false, true]);
});

test('gives each unit a team colour', () => {
  const screen = fakeScreen();
  const render = createRender({ units: { end: 3, alive: [1, 1, 1] }, positions: { x: [0, 1, 2], z: [0, 0, 0] }, screen, palette, light });
  render.step(1);
  render.draw(1);
  const mesh = unitsIn(screen.drawn[0]?.scene);
  const colours = [0, 1, 2].map((unit) => { const colour = new Color(); mesh.getColorAt(unit, colour); return `#${colour.getHexString()}`; });
  assert.deepEqual(colours, ['#ff0000', '#0000ff', '#ff0000']);
});

test('updates and draws within budget', () => {
  const screen = fakeScreen();
  const x = new Float32Array(budget.units);
  const render = createRender({ units: { end: budget.units, alive: new Uint8Array(budget.units).fill(1) }, positions: { x, z: x }, screen, palette, light });
  const times: number[] = [];
  for (let i = 0; i < 600; i++) {
    for (let unit = 0; unit < budget.units; unit++) x[unit] = unit + i * 0.05;
    const start = performance.now();
    render.step(1 / 60);
    render.draw(0.5);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? Infinity;
  assert.ok(median < budget.frameMs, `${median.toFixed(4)} ms, budget is ${budget.frameMs} ms`);
});

test('a unit that reuses a dead unit\'s number appears in place', () => {
  const screen = fakeScreen();
  const alive = [1];
  const x = [10];
  const render = createRender({ units: { end: 1, alive }, positions: { x, z: [0] }, screen, palette, light });
  render.step(1);
  alive[0] = 0;
  render.step(1);
  alive[0] = 1;
  x[0] = 50;
  render.step(1);
  render.draw(0);
  assert.equal(new Vector3().setFromMatrixPosition(matrixOf(unitsIn(screen.drawn[0]?.scene), 0)).x, 50);
});

test('spends nothing on numbers that were never used', () => {
  const screen = fakeScreen();
  const render = createRender({ units: { end: 1, alive: [1, 0, 0] }, positions: { x: [1, 0, 0], z: [0, 0, 0] }, screen, palette, light });
  render.step(1);
  render.draw(1);
  assert.equal(unitsIn(screen.drawn[0]?.scene).count, 1);
});

test('sends new positions to the graphics card on every draw', () => {
  const screen = fakeScreen();
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x: [1], z: [0] }, screen, palette, light });
  render.step(1);
  render.draw(0);
  const before = unitsIn(screen.drawn[0]?.scene).instanceMatrix.version;
  render.draw(1);
  assert.equal(unitsIn(screen.drawn[1]?.scene).instanceMatrix.version, before + 1);
});

test('units cast shadows and never vanish when they walk far', () => {
  const screen = fakeScreen();
  createRender({ units: { end: 1, alive: [1] }, positions: { x: [1], z: [0] }, screen, palette, light }).draw(0);
  const mesh = unitsIn(screen.drawn[0]?.scene);
  assert.equal(mesh.castShadow, true);
  assert.equal(mesh.frustumCulled, false);
});

test('the picture keeps the proportions of the screen', () => {
  const screen = fakeScreen();
  createRender({ units: { end: 1, alive: [1] }, positions: { x: [1], z: [0] }, screen, palette, light }).draw(0);
  const camera = screen.drawn[0]?.camera;
  assert.ok(camera instanceof PerspectiveCamera);
  assert.equal(camera.aspect, 2);
  assert.equal(camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0], 2);
});

test('a unit that walks diagonally faces exactly that way', () => {
  const screen = fakeScreen();
  const x = [0];
  const z = [0];
  const render = createRender({ units: { end: 1, alive: [1] }, positions: { x, z }, screen, palette, light });
  for (let i = 1; i <= 60; i++) { x[0] = i * -0.05; z[0] = i * -0.05; render.step(1 / 60); }
  render.draw(1);
  const forward = new Vector3(0, 0, 1).transformDirection(matrixOf(unitsIn(screen.drawn[0]?.scene), 0));
  assert.deepEqual([forward.x.toFixed(3), forward.z.toFixed(3)], ['-0.707', '-0.707']);
});
