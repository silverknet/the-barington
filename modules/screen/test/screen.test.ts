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
  screen.draw(scene, camera);
  await screen.ready;
  screen.draw(scene, camera);
  const expected = '${backend}' === 'webgpu' && await navigator.gpu?.requestAdapter() ? 'webgpu' : 'webgl';
  screen.draw(scene, camera);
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
    screen.draw(scene, camera);
    const { drawCalls } = screen.stats;
    screen.dispose();
    return drawCalls;
  };
  report(await count(true) - await count(false));
`;

interface FilterReport extends Readonly<Record<'tinted' | 'plain' | 'grey' | 'pale' | 'vivid', readonly (readonly number[])[]>> {
  readonly calls: number;
  readonly backend: string;
}
const isReport = (value: unknown): value is FilterReport => typeof value === 'object' && value !== null && 'tinted' in value && 'backend' in value;

/** Three boxes, dark, middle and light grey, and a green one. Reports their colours through every filter, and what it costs. */
const FILTERED = (withoutWebGpu: boolean) => `
  ${withoutWebGpu ? "Object.defineProperty(navigator, 'gpu', { value: undefined });" : ''}
  import { BoxGeometry, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
  const { createScreen } = await import('/src/index.ts');
  const screen = createScreen({ canvas, backend: 'webgpu' });
  screen.resize(400, 100, 1);
  const scene = new Scene();
  scene.background = new Color('#000000');
  ['#202020', '#808080', '#f0f0f0', '#209020'].forEach((color, i) => {
    const box = new Mesh(new BoxGeometry(0.9, 0.9, 0.01), new MeshBasicMaterial({ color }));
    box.position.x = i - 1.5;
    scene.add(box);
  });
  const camera = new PerspectiveCamera(Math.atan(0.05) * 360 / Math.PI, 4, 0.1, 20);
  camera.position.z = 10;
  const copy = Object.assign(document.createElement('canvas'), { width: 400, height: 100 }).getContext('2d', { willReadFrequently: true });
  const seen = () => {
    screen.draw(scene, camera);
    copy.drawImage(canvas, 0, 0);
    return [50, 150, 250, 350].map((x) => [...copy.getImageData(x, 50, 1, 1).data.slice(0, 3)]);
  };
  const look = { shadows: '#4030c0', lights: '#ffd080', strength: 1, vividness: 1 };
  // A filter that is set before the screen is ready counts too.
  screen.filter(look);
  await screen.ready;
  const tinted = seen(), calls = screen.stats.drawCalls;
  screen.filter({ ...look, strength: 0 });
  const plain = seen();
  screen.filter({ ...look, shadows: '#909090', lights: '#505050' });
  const grey = seen();
  screen.filter({ ...look, strength: 0, vividness: 0 });
  const pale = seen();
  screen.filter({ ...look, strength: 0, vividness: 1.5 });
  report({ tinted, plain, grey, pale, vivid: seen(), calls, backend: screen.backend });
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
  test(`a filter tints shadows and lights, and can change at any time${withoutWebGpu ? ', also without WebGPU' : ''}`, { timeout: 30_000 }, async () => {
    const report = await reportOf({ folder, script: FILTERED(withoutWebGpu) });
    assert.ok(isReport(report));
    const { tinted, plain, grey, pale, vivid, calls, backend } = report;
    if (withoutWebGpu) assert.equal(backend, 'webgl');
    const near = (one: readonly number[], other: readonly number[]) => one.every((value, i) => Math.abs(value - (other[i] ?? NaN)) <= 2);
    const [[dr = NaN, dg = NaN, db = NaN] = [], , [lr = NaN, , lb = NaN] = []] = tinted;
    assert.ok(db > dr + 5 && dr > dg, `dark grey became ${tinted[0]?.join()}`);
    assert.ok(lr > lb + 10, `light grey became ${tinted[2]?.join()}`);
    [[32, 32, 32], [128, 128, 128], [240, 240, 240], [32, 144, 32]].forEach((colour, i) => {
      assert.ok(near(plain[i] ?? [], colour), `without strength ${colour.join()} became ${plain[i]?.join()}`);
      assert.ok(near(grey[i] ?? [], colour), `with grey tints ${colour.join()} became ${grey[i]?.join()}`);
    });
    const [r = NaN, g = NaN, b = NaN] = pale[3] ?? [], [, more = NaN, less = NaN] = vivid[3] ?? [];
    assert.ok(Math.abs(r - g) <= 1 && Math.abs(g - b) <= 1, `green without vividness became ${pale[3]?.join()}`);
    assert.ok(more - less > 144 - 32 + 5, `vivid green became ${vivid[3]?.join()}`);
    // Four boxes, and one triangle over the picture that is needed without a filter too.
    assert.equal(calls, 5);
  });
}
