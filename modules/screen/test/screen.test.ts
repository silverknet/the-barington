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
  const vivid = seen();
  screen.filter();
  const off = seen();
  screen.filter(look);
  const again = seen();
  // A green without any blue, as bright as grass in the sun, and a pale tint.
  scene.children[3].material.color.set('#60a000');
  // Behind a filter, three.js looks for changed materials once per frame of the browser.
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  screen.filter({ ...look, lights: '#c0b0ff' });
  const grass = seen()[3];

  /** True, or else the colours that are wrong. */
  const check = (fine, ...colours) => fine || colours.join(' ');
  const same = (colours) => check(
    [[32, 32, 32], [128, 128, 128], [240, 240, 240], [32, 144, 32]].every((wanted, i) => wanted.every((value, part) => Math.abs(value - colours[i][part]) <= 2)),
    ...colours);
  const brightness = (colour) => { const { r, g, b } = new Color(...colour.map((value) => value / 255)).convertSRGBToLinear(); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const natural = brightness([96, 160, 0]);
  const [[dr, dg, db], , [lr, , lb]] = tinted, [r, g, b] = pale[3], [, more, less] = vivid[3];
  report({
    darkGetsItsTint: check(db > dr + 5 && dr > dg, tinted[0]), lightGetsItsTint: check(lr > lb + 10, tinted[2]),
    noStrengthChangesNothing: same(plain), greyTintsChangeNothing: same(grey),
    withoutVividnessAllIsGrey: check(Math.abs(r - g) <= 1 && Math.abs(g - b) <= 1, pale[3]), vividIsStronger: check(more - less > 144 - 32 + 5, vivid[3]),
    offIsNatural: same(off), onAgainIsTheSame: check(again.join() === tinted.join(), ...again),
    grassGetsItsTint: check(grass[2] > 60, grass), grassStaysAsBright: check(Math.abs(brightness(grass) / natural - 1) < 0.06, grass),
    calls, fallsBack: ${!withoutWebGpu} || screen.backend === 'webgl',
  });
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
    // Four boxes, and one triangle over the picture that is needed without a filter too.
    assert.deepEqual(await reportOf({ folder, script: FILTERED(withoutWebGpu) }), {
      darkGetsItsTint: true, lightGetsItsTint: true, noStrengthChangesNothing: true, greyTintsChangeNothing: true, withoutVividnessAllIsGrey: true, vividIsStronger: true,
      offIsNatural: true, onAgainIsTheSame: true, grassGetsItsTint: true, grassStaysAsBright: true, calls: 5, fallsBack: true,
    });
  });
}
