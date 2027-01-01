import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

/** Looks at the meadow from several places, 240 pixels wide. The sky is red, so that it is easy to tell from grass. */
const PAGE = (forceWebGL: boolean) => `
  import { AmbientLight, Color, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createMeadow } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.setSize(240, 240, false);
  const copy = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }).getContext('2d', { willReadFrequently: true });
  const meadow = createMeadow({ palette: { sky: '#a0c0e0', ground: '#608040', sun: '#ffffff', shade: '#8090a0', teams: [] }, reach: 50 });
  const scene = new Scene();
  scene.background = new Color('#ff0000');
  scene.add(meadow.object, new AmbientLight('white', 3));
  let grass;
  meadow.object.traverse((part) => { if (part.geometry?.isInstancedBufferGeometry) grass = part; });

  /** At this height a picture is as wide as the camera is high. */
  const camera = new PerspectiveCamera(Math.atan(0.5) * 360 / Math.PI, 1, 0.01, 3000);
  const look = (from, to) => {
    camera.position.set(...from);
    camera.up.set(0, from[1] === to[1] ? 1 : 0, from[1] === to[1] ? 0 : -1);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    copy.drawImage(canvas, 0, 0);
    return copy.getImageData(0, 0, 240, 240).data;
  };
  const down = (x, height, z) => look([x, height, z], [x, 0, z]);
  const isSky = (data, x, y) => data[(y * 240 + x) * 4] > 200 && data[(y * 240 + x) * 4 + 1] < 60;

  /** How much of the sky just above the horizon is hidden, seen from as high as a mouse. */
  const hidden = (x, z) => {
    const data = look([x, 0.1, z], [x, 0.1, z - 1]);
    let count = 0;
    for (let px = 0; px < 240; px++) for (let py = 100; py < 118; py++) if (!isSky(data, px, py)) count++;
    return count / (240 * 18);
  };
  const around = [[0, 0], [30, 20], [-400, 250], [700, -600]].map(([x, z]) => Math.max(...[0, 7, 14, 21, 28].map((more) => hidden(x + more, z))));
  grass.visible = false;
  const without = hidden(0, 0);
  grass.visible = true;

  /** Average difference between two pictures, when the second is moved this many pixels to the right. */
  const difference = (one, other, moved) => {
    let sum = 0;
    for (let y = 60; y < 180; y++) for (let x = 60; x < 180; x++) sum += Math.abs(one[(y * 240 + x) * 4 + 1] - other[(y * 240 + x - moved) * 4 + 1]);
    return sum / (120 * 120);
  };
  const first = down(0, 12, 0), second = down(1, 12, 0);
  const staysPut = difference(first, second, 20) < difference(first, second, 0) / 2;
  /** How much of a picture is grass. */
  const grassIn = (picture) => { const all = picture(); grass.visible = false; const ground = picture(); grass.visible = true; return difference(all, ground, 0); };
  const fromAbove = (height) => grassIn(() => down(3, height, 5));
  // Looking ahead, grass grows at the place that is looked at, and not around the camera.
  const ahead = grassIn(() => { camera.zoom = 4; camera.updateProjectionMatrix(); const data = look([3, 18, 29], [3, 0, 5]); camera.zoom = 1; camera.updateProjectionMatrix(); return data; });
  report({ growsAhead: ahead > 1,  grassEverywhere: around.every((share) => share > 0.03), without, staysPut, seenFromNear: fromAbove(12) > 1, seenFromFarAway: fromAbove(900) });
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`grass grows wherever the camera looks, and stays where it is, with ${name}`, { timeout: 30_000 }, async () => {
    const seen = await reportOf({ folder: `${import.meta.dirname}/..`, script: PAGE(forceWebGL) });
    assert.deepEqual(seen, { growsAhead: true, grassEverywhere: true, without: 0, staysPut: true, seenFromNear: true, seenFromFarAway: 0 });
  });
}
