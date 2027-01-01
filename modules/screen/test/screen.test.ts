import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

const folder = `${import.meta.dirname}/..`;

/** Draws a red box in a real browser and reports what ended up on the canvas. */
const PAGE = (backend: string) => `
  import { AmbientLight, BoxGeometry, Color, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene } from 'three';
  import { createScreen } from '/src/index.ts';
  const screen = createScreen({ canvas, backend: '${backend}' });
  screen.resize(200, 100, 2);
  const scene = new Scene();
  scene.background = new Color('blue');
  scene.add(new AmbientLight('white', 4), new Mesh(new BoxGeometry(), new MeshLambertMaterial({ color: 'red' })));
  const camera = new PerspectiveCamera(50, screen.aspect, 0.1, 10);
  camera.position.z = 3;
  screen.draw(scene, camera, 0.5);
  await screen.ready;
  screen.draw(scene, camera, 0.5);
  const expected = '${backend}' === 'webgpu' && await navigator.gpu?.requestAdapter() ? 'webgpu' : 'webgl';
  screen.draw(scene, camera, 0.5);
  const copy = document.createElement('canvas').getContext('2d');
  copy.drawImage(canvas, 0, 0);
  const pixel = (x, y) => [...copy.getImageData(x, y, 1, 1).data.slice(0, 3)];
  report({ size: [canvas.width, canvas.height], aspect: screen.aspect, middle: pixel(200, 100), corner: pixel(5, 5), honest: screen.backend === expected, ...screen.stats });
`;

/** Counts draw calls for a box on a floor, without and with shadows. */
const SHADOWS = (backend: string) => `
  import { BoxGeometry, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene } from 'three';
  import { createScreen } from '/src/index.ts';
  const count = async (castShadow) => {
    const screen = createScreen({ canvas: document.createElement('canvas'), backend: '${backend}' });
    await screen.ready;
    screen.resize(200, 100, 1);
    const box = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
    const floor = new Mesh(new BoxGeometry(5, 0.1, 5), new MeshLambertMaterial());
    const sun = new DirectionalLight();
    sun.castShadow = box.castShadow = castShadow;
    floor.receiveShadow = true;
    const scene = new Scene();
    scene.add(box, floor, sun);
    const camera = new PerspectiveCamera(50, 2, 0.1, 20);
    camera.position.z = 8;
    screen.draw(scene, camera, 0.5);
    const { drawCalls } = screen.stats;
    screen.dispose();
    return drawCalls;
  };
  report(await count(true) - await count(false));
`;

/** Draws with effects that only write down what they are asked to do. */
const FILTERED = (backend: string, withoutWebGpu: boolean) => `
  ${withoutWebGpu ? "Object.defineProperty(navigator, 'gpu', { value: undefined });" : ''}
  import { PerspectiveCamera, Scene } from 'three';
  const { createScreen } = await import('/src/index.ts');
  const told = [];
  const createPost = ({ renderer, filter }) => {
    told.push('made for ' + filter + (renderer.isWebGPURenderer ? '' : ' without a renderer'));
    return { set: (next) => told.push('set ' + next), draw: (scene, camera, seconds) => told.push('draw ' + [scene.name, camera.name, seconds]), dispose: () => told.push('gone') };
  };
  const screen = createScreen({ canvas, backend: '${backend}', createPost });
  const scene = Object.assign(new Scene(), { name: 'scene' }), camera = Object.assign(new PerspectiveCamera(), { name: 'camera' });
  const draw = () => screen.draw(scene, camera, 0.5);
  // A filter that is set before the screen is ready counts too.
  screen.filter('first');
  draw();
  await screen.ready;
  draw();
  screen.filter('second');
  draw();
  screen.filter();
  draw();
  screen.filter('third');
  draw();
  screen.dispose();
  report({ told, backend: screen.backend });
`;

/** On WebGPU, three.js draws one extra triangle over the whole picture to convert its colours. */
const COSTS = { webgl: { drawCalls: 1, triangles: 12 }, webgpu: { drawCalls: 2, triangles: 13 } };

for (const backend of ['webgl', 'webgpu'] as const) {
  test(`draws with ${backend} in a real browser`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await reportOf({ folder, script: PAGE(backend) }), { size: [400, 200], aspect: 2, middle: [255, 0, 0], corner: [0, 0, 255], honest: true, ...COSTS[backend] });
  });

  test(`draws shadows with ${backend}, and counts them`, { timeout: 30_000 }, async () => {
    assert.equal(await reportOf({ folder, script: SHADOWS(backend) }), 1);
  });
}

for (const withoutWebGpu of [false, true]) {
  test(`pictures go through the effects while there is a filter${withoutWebGpu ? ', also without WebGPU' : ''}`, { timeout: 30_000 }, async () => {
    const report = await reportOf({ folder, script: FILTERED('webgpu', withoutWebGpu) });
    assert.ok(report && typeof report === 'object' && 'told' in report && 'backend' in report);
    assert.deepEqual(report.told, ['made for first', 'draw scene,camera,0.5', 'set second', 'draw scene,camera,0.5', 'set third', 'draw scene,camera,0.5', 'gone']);
    if (withoutWebGpu) assert.equal(report.backend, 'webgl');
  });
}

test('plain webgl has no effects', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: FILTERED('webgl', false) }), { told: [], backend: 'webgl' });
});
