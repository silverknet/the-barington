import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Vector3, type Camera, type Scene } from 'three';
import { createStage } from '@barington/stage';

const palette = { sky: '#a0c0e0', ground: '#608040', sun: '#ffffff', shade: '#8090a0', teams: ['#ff0000', '#0000ff'] };

function setUp(reach: number) {
  const drawn: { scene: Scene; camera: Camera }[] = [];
  const screen = { ready: Promise.resolve(), backend: 'webgpu' as const, aspect: 2, stats: { drawCalls: 0, triangles: 0 }, resize() {}, draw(scene: Scene, camera: Camera) { drawn.push({ scene, camera }); }, dispose() {} };
  return { stage: createStage({ screen, palette, reach }), drawn };
}

test('draws what was added, seen through its own camera', () => {
  const { stage, drawn } = setUp(20);
  const object = new Group();
  stage.add(object);
  stage.moveCamera();
  stage.draw();
  assert.equal(drawn.length, 1);
  assert.ok(drawn[0]?.scene.children.includes(object));
  assert.equal(drawn[0]?.camera, stage.camera);
});

test('the first view shows the whole action', () => {
  for (const reach of [10, 60]) {
    const { stage } = setUp(reach);
    stage.moveCamera();
    for (const [x, z] of [[-reach, 0], [reach, 0], [0, -reach], [0, reach]] as const) {
      const seen = new Vector3(x, 0, z).project(stage.camera);
      assert.ok(Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1, `${x}, ${z} is outside the picture at ${reach} metres`);
    }
  }
});

test('the picture keeps the proportions of the screen', () => {
  const { stage } = setUp(20);
  stage.moveCamera();
  assert.equal(stage.camera.aspect, 2);
});
