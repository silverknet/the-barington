import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/**
 * Seen from straight above, 12 metres wide, 20 pixels per metre. The figure is a box, 1 metre to its left and 2 metres ahead.
 * Its second pose pulls the box back by 4 metres. Reports the colour at places on the ground.
 */
const PAGE = (forceWebGL: boolean) => `<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module">
  import { AmbientLight, BoxGeometry, Color, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createFigures } from '/src/index.ts';
  const canvas = document.querySelector('canvas');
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
    palette: { sky: '#a0c0e0', ground: '#608040', sun: '#ffffff', shade: '#8090a0', teams: ['#ff0000', '#0000ff'] },
    rig: { near: shape, middle: shape, far: shape, clips: [], poses, boneCount: 1, walkSpeed: 1, swingLands: 0.5 },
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
  document.title = JSON.stringify({ first: at(2, -1), mirrored: at(2, 1), unposed: at(0, -1), second: at(-3, 2), start: at(-1, 2), end: at(-5, 2) });
</script>`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`bends, turns and colours figures on the graphics card with ${name}`, { timeout: 30_000 }, async () => {
    const server = await createServer({
      root: `${import.meta.dirname}/..`, logLevel: 'silent', server: { port: 0 },
      plugins: [{ name: 'page', configureServer: (dev) => { dev.middlewares.use('/draw', (_request, response) => {
        void dev.transformIndexHtml('/draw', PAGE(forceWebGL)).then((ready) => { response.setHeader('content-type', 'text/html'); response.end(ready); });
      }); } }],
    });
    await server.listen();
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', ({ message }) => errors.push(message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(`${server.resolvedUrls?.local[0]}draw`);
      await page.waitForFunction('document.title !== ""', undefined, { timeout: 20_000 }).catch(() => errors.push('nothing was drawn'));
      assert.deepEqual(errors, []);
      const seen: unknown = JSON.parse(await page.title());
      // The first stands in its first pose. The second is halfway between both, so its box is beside it.
      assert.deepEqual(seen, { first: 'red', mirrored: 'green', unposed: 'green', second: 'blue', start: 'green', end: 'green' });
    } finally {
      await browser.close();
      await server.close();
    }
  });
}
