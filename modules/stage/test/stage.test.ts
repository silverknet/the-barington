import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DirectionalLight, Group, HemisphereLight, Vector3, type Camera, type Scene } from 'three';
import { createStage } from '@barington/stage';

const palette = { sky: '#a0c0e0', ground: '#608040', teams: ['#ff0000', '#0000ff'] };
const light = { sun: '#ffeedd', sunStrength: 3, above: '#4060ff', below: '#806020', ambientStrength: 1.5 };

function setUp(reach: number, aspect = 2) {
  const drawn: { scene: Scene; camera: Camera; seconds: number }[] = [];
  const screen = { ready: Promise.resolve(), backend: 'webgpu' as const, aspect, stats: { drawCalls: 0, triangles: 0 }, resize() {}, filter() {}, draw(scene: Scene, camera: Camera, seconds: number) { drawn.push({ scene, camera, seconds }); }, dispose() {} };
  return { stage: createStage({ screen, palette, light, reach }), drawn, screen };
}

test('draws what was added, seen through its own camera', () => {
  const { stage, drawn } = setUp(20);
  const object = new Group();
  stage.add(object);
  stage.moveCamera();
  stage.draw(1 / 60);
  assert.equal(drawn.length, 1);
  assert.ok(drawn[0]?.scene.children.includes(object));
  assert.equal(drawn[0]?.camera, stage.camera);
  assert.equal(drawn[0]?.seconds, 1 / 60);
});

test('the sun and the ambient light have their colours and strengths, and can change', () => {
  const { stage, drawn } = setUp(20), other = { sun: '#112233', sunStrength: 0.5, above: '#00ff00', below: '#ff0000', ambientStrength: 0 };
  const look = () => {
    stage.draw(1 / 60);
    const all = drawn.at(-1)?.scene.children ?? [], sun = all.find((child) => child instanceof DirectionalLight), ambient = all.find((child) => child instanceof HemisphereLight);
    assert.ok(sun instanceof DirectionalLight && ambient instanceof HemisphereLight);
    return { sun: `#${sun.color.getHexString()}`, sunStrength: sun.intensity, above: `#${ambient.color.getHexString()}`, below: `#${ambient.groundColor.getHexString()}`, ambientStrength: ambient.intensity };
  };
  assert.deepEqual(look(), light);
  stage.shine(other);
  assert.deepEqual(look(), other);
});

test('the first view shows the whole action', () => {
  for (const [reach, aspect] of [[10, 2], [60, 2], [60, 0.6]] as const) {
    const { stage } = setUp(reach, aspect);
    stage.moveCamera();
    for (const [x, z] of [[-reach, 0], [reach, 0], [0, -reach], [0, reach]] as const) {
      const seen = new Vector3(x, 0, z).project(stage.camera);
      assert.ok(Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1, `${x}, ${z} is outside the picture at ${reach} metres and ${aspect}`);
    }
  }
});

test('the picture keeps the proportions of the screen', () => {
  const { stage, screen } = setUp(20);
  stage.moveCamera();
  assert.equal(stage.camera.aspect, 2);
  const before = new Vector3(5, 0, 0).project(stage.camera).x;
  screen.aspect = 1;
  stage.moveCamera();
  assert.equal(stage.camera.aspect, 1);
  assert.ok(Math.abs(new Vector3(5, 0, 0).project(stage.camera).x - before * 2) < 1e-9);
});

test('things that only cast shadows stay out of the picture', () => {
  const { stage, drawn } = setUp(20);
  const object = new Group(), part = new Group();
  object.add(part);
  stage.addShadows(object);
  stage.draw(1 / 60);
  assert.ok(drawn[0]?.scene.children.includes(object));
  for (const hidden of [object, part]) assert.equal(hidden.layers.test(stage.camera.layers), false);
});

test('one sun casts shadows over everything in the first view, also of things only meant for shadows', () => {
  for (const reach of [10, 60]) {
    const { stage, drawn } = setUp(reach);
    const object = new Group();
    stage.addShadows(object);
    stage.moveCamera();
    stage.draw(1 / 60);
    const suns = drawn[0]?.scene.children.filter((child) => child instanceof DirectionalLight && child.castShadow) ?? [];
    assert.equal(suns.length, 1);
    const [sun] = suns;
    assert.ok(sun instanceof DirectionalLight);
    assert.ok(object.layers.test(sun.shadow.camera.layers));
    drawn[0]?.scene.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    for (const [x, z] of [[-reach, 0], [reach, 0], [0, -reach], [0, reach]] as const) {
      const lit = new Vector3(x, 1, z).project(sun.shadow.camera);
      assert.ok(Math.max(Math.abs(lit.x), Math.abs(lit.y), Math.abs(lit.z)) < 1, `${x}, ${z} has no shadow at ${reach} metres`);
    }
  }
});
