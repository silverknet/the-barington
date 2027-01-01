import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

/**
 * Seen from straight above, 12 metres wide, 20 pixels per metre. The figure is a box, 1 metre to its left and 2 metres ahead.
 * Its second pose pulls the box back by 4 metres. Reports the colour at places on the ground.
 */
const PAGE = (forceWebGL: boolean) => `
  import { AmbientLight, BoxGeometry, Color, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createFigures } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.setSize(240, 240, false);

  const box = new BoxGeometry(0.8, 0.8, 0.8).translate(1, 0, 2);
  const count = box.attributes.position.count, zeros = new Float32Array(count);
  const shape = { points: box.attributes.position.array, bones: zeros, materials: zeros, light: new Float32Array(count).fill(1), triangles: box.index.array };
  const poses = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -4);
  const team = { colour: '#ffffff', team: true, shine: 0, grain: 'plain', grainSize: 1, grainDepth: 0 };
  const figures = createFigures({
    units: { end: 2, alive: [1, 1] },
    places: { x: [0, -3], z: [0, 3], facingX: [1, 1], facingZ: [0, 0], speed: [0, 0] },
    poses: { from: [0, 0], to: [1, 1], mix: [0, 0.5] },
    teams: [0, 1],
    palette: { sky: '#a0c0e0', ground: '#608040', teams: ['#ff0000', '#0000ff'] }, paintBox: { paints: {}, leaning: { dark: '#000080', light: '#808000', strength: 0 } },
    light: { sun: '#ffffff', sunStrength: 3, above: '#a0c0e0', below: '#8090a0', ambientStrength: 1.7 },
    rig: { near: shape, middle: shape, far: shape, clips: [], poses, boneCount: 1, walkSpeed: 1, runSpeed: 3 },
    materials: { team },
  });
  const scene = new Scene();
  scene.background = new Color('#00ff00');
  scene.add(figures.object, new AmbientLight('white', 3));
  const camera = new PerspectiveCamera(Math.atan(6 / 60) * 360 / Math.PI, 1, 1, 100);
  camera.position.set(0, 60, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  figures.step(1 / 30);
  figures.update({ between: 1, camera, height: 240 });
  renderer.render(scene, camera);
  const copy = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }).getContext('2d');
  copy.drawImage(canvas, 0, 0);
  const at = (x, z) => ['red', 'green', 'blue'][[...copy.getImageData(120 + x * 20, 120 + z * 20, 1, 1).data.slice(0, 3)].reduce((best, value, i, all) => value > all[best] ? i : best, 0)];
  report({ first: at(2, -1), mirrored: at(2, 1), unposed: at(0, -1), second: at(-3, 2), start: at(-1, 2), end: at(-5, 2) });
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`bends, turns and colours figures on the graphics card with ${name}`, { timeout: 30_000 }, async () => {
    const seen = await reportOf({ folder: `${import.meta.dirname}/..`, script: PAGE(forceWebGL) });
    // The first stands in its first pose. The second is halfway between both, so its box is beside it.
    assert.deepEqual(seen, { first: 'red', mirrored: 'green', unposed: 'green', second: 'blue', start: 'green', end: 'green' });
  });
}

/** Two boxes of polished metal from straight above. One is flat and reflects the sky, the other leans and reflects the horizon. There is no light in the scene, so all that is seen is what they reflect. */
const MIRROR = (forceWebGL: boolean) => `
  import { BoxGeometry, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createFigures } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.setSize(120, 120, false);
  const box = new BoxGeometry(2, 2, 2), count = box.attributes.position.count, zeros = new Float32Array(count);
  const shape = { points: box.attributes.position.array, bones: zeros, materials: zeros, light: new Float32Array(count).fill(1), triangles: box.index.array };
  const light = { sun: '#ffffff', sunStrength: 0, above: '#ff0000', below: '#000000', ambientStrength: 1.7 };
  const figures = createFigures({
    units: { end: 2, alive: [1, 1] }, places: { x: [0, 3], z: [0, 0], facingX: [0, 0], facingZ: [1, 1], speed: [0, 0] }, poses: { from: [0, 1], to: [0, 1], mix: [0, 0] }, teams: [0, 0],
    palette: { sky: '#00ff00', ground: '#00ff00', teams: ['#ffffff', '#ffffff'] }, paintBox: { paints: {}, leaning: { dark: '#000080', light: '#808000', strength: 0 } }, light,
    rig: { near: shape, middle: shape, far: shape, clips: [], poses: Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0.766, -0.643, 0, 0, 0.643, 0.766, 0), boneCount: 1, walkSpeed: 1, runSpeed: 3 },
    materials: { steel: { colour: '#ffffff', team: false, shine: 1, grain: 'plain', grainSize: 1, grainDepth: 0 } },
  });
  const scene = new Scene();
  scene.add(figures.object);
  const camera = new PerspectiveCamera(24, 1, 1, 100);
  camera.position.set(0, 20, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const copy = Object.assign(document.createElement('canvas'), { width: 120, height: 120 }).getContext('2d', { willReadFrequently: true });
  const seen = (light) => {
    if (light) figures.shine(light);
    figures.step(1 / 30);
    figures.update({ between: 1, camera, height: 120 });
    renderer.render(scene, camera);
    copy.drawImage(canvas, 0, 0);
    return [60, 102].map((x) => [...copy.getImageData(x, 60, 1, 1).data.slice(0, 3)]);
  };
  const all = [seen(), seen({ ...light, above: '#0000ff' }), seen({ ...light, above: '#0000ff', ambientStrength: 0.5 }), seen({ ...light, ambientStrength: 0 })];
  report([0, 1].map((box) => {
    const [[red, none], [same, , blue], [, , dim], [dark, , black]] = all.map((boxes) => boxes[box]);
    return { red: red > 60, none, same, blue: blue > 60, dimmer: dim > 10 && dim < blue - 30, dark: Math.max(dark, black) };
  }));
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`metal reflects the ambient light with ${name}`, { timeout: 30_000 }, async () => {
    const seen = await reportOf({ folder: `${import.meta.dirname}/..`, script: MIRROR(forceWebGL) });
    const each = { red: true, none: 0, same: 0, blue: true, dimmer: true, dark: 0 };
    assert.deepEqual(seen, [each, each]);
  });
}

/** Three matte boxes from straight above: one in the colour of its team, one in a dark shade of steel, and one in a colour of its own. */
const PAINTED = (forceWebGL: boolean) => `
  import { AmbientLight, BoxGeometry, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createFigures } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.setSize(120, 120, false);
  const one = new BoxGeometry(1, 1, 1), count = one.attributes.position.count, points = [], materials = [], triangles = [];
  for (const [number, x] of [-2, 0, 2].entries()) {
    points.push(...one.clone().translate(x, 0, 0).attributes.position.array);
    materials.push(...new Array(count).fill(number));
    triangles.push(...[...one.index.array].map((corner) => corner + number * count));
  }
  const shape = { points, bones: new Float32Array(count * 3), materials, light: new Float32Array(count * 3).fill(1), triangles };
  const matte = { team: false, shine: 0, grain: 'plain', grainSize: 1, grainDepth: 0 };
  const palette = { sky: '#000000', ground: '#000000', teams: ['#ff0000'] }, leaning = { dark: '#000080', light: '#808000', strength: 0 };
  const figures = createFigures({
    units: { end: 1, alive: [1] }, places: { x: [0], z: [0], facingX: [0], facingZ: [1], speed: [0] }, poses: { from: [0], to: [0], mix: [0] }, teams: [0],
    palette, paintBox: { paints: { steel: '#00ff00' }, leaning }, light: { sun: '#ffffff', sunStrength: 0, above: '#000000', below: '#000000', ambientStrength: 0 },
    rig: { near: shape, middle: shape, far: shape, clips: [], poses: Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0), boneCount: 1, walkSpeed: 1, runSpeed: 3 },
    materials: { team: { ...matte, colour: '#ffffff', team: true }, dark: { ...matte, colour: { of: 'steel', lighter: -0.5 } }, own: { ...matte, colour: '#ff00ff' } },
  });
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 100);
  scene.add(figures.object, new AmbientLight('white', 3));
  camera.position.set(0, 20, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const copy = Object.assign(document.createElement('canvas'), { width: 120, height: 120 }).getContext('2d', { willReadFrequently: true });
  const seen = () => {
    figures.step(1 / 30);
    figures.update({ between: 1, camera, height: 120 });
    renderer.render(scene, camera);
    copy.drawImage(canvas, 0, 0);
    return [32, 60, 88].map((x) => [...copy.getImageData(x, 60, 1, 1).data.slice(0, 3)]);
  };
  const before = seen();
  figures.paint({ palette: { ...palette, teams: ['#00ff00'] }, paintBox: { paints: { steel: '#0000ff' }, leaning } });
  const after = seen(), bright = (value) => value > 180, dim = (value) => value > 30 && value < 160;
  report({
    team: [before[0], after[0]].map(([r, g, b]) => bright(r) ? 'red' : bright(g) ? 'green' : 'neither'),
    steel: [before[1], after[1]].map(([r, g, b]) => dim(g) && g > Math.max(r, b) * 2 ? 'dark green' : dim(b) && b > Math.max(r, g) * 2 ? 'dark blue' : 'neither'),
    own: [before[2], after[2]].map(([r, g, b]) => bright(r) && bright(b) && g < 30),
  });
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`materials are shades of paints, and take other paints at once, with ${name}`, { timeout: 30_000 }, async () => {
    const seen = await reportOf({ folder: `${import.meta.dirname}/..`, script: PAINTED(forceWebGL) });
    assert.deepEqual(seen, { team: ['red', 'green'], steel: ['dark green', 'dark blue'], own: [true, true] });
  });
}
