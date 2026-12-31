import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/** Draws a red box in a real browser and reports what ended up on the canvas. */
const PAGE = (backend: string) => `<!doctype html><canvas></canvas><script type="module">
  import { AmbientLight, BoxGeometry, Color, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene } from 'three';
  import { createScreen } from '/src/index.ts';
  const canvas = document.querySelector('canvas');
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
  document.title = JSON.stringify({ size: [canvas.width, canvas.height], aspect: screen.aspect, middle: pixel(200, 100), corner: pixel(5, 5), honest: screen.backend === expected, ...screen.stats });
</script>`;

/** Counts draw calls for a box on a floor, without and with shadows. */
const SHADOWS = (backend: string) => `<!doctype html><canvas></canvas><script type="module">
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
  document.title = JSON.stringify(await count(true) - await count(false));
</script>`;

/** Opens the page in Chrome and returns what it wrote in its title. */
async function reportOf(html: string): Promise<unknown> {
  const server = await createServer({
    root: `${import.meta.dirname}/..`,
    logLevel: 'error',
    server: { port: 0 },
    plugins: [{ name: 'page', configureServer: (dev) => { dev.middlewares.use('/draw', (_request, response) => {
      void dev.transformIndexHtml('/draw', html).then((ready) => { response.setHeader('content-type', 'text/html'); response.end(ready); });
    }); } }],
  });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${server.resolvedUrls?.local[0]}draw`);
    await page.waitForFunction('document.title !== ""', undefined, { timeout: 20_000 }).catch(() => assert.fail(errors.join() || 'nothing was drawn'));
    const report: unknown = JSON.parse(await page.title());
    return report;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** On WebGPU, three.js draws one extra triangle over the whole picture to convert its colours. */
const COSTS = { webgl: { drawCalls: 1, triangles: 12 }, webgpu: { drawCalls: 2, triangles: 13 } };

for (const backend of ['webgl', 'webgpu'] as const) {
  test(`draws with ${backend} in a real browser`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await reportOf(PAGE(backend)), { size: [400, 200], aspect: 2, middle: [255, 0, 0], corner: [0, 0, 255], honest: true, ...COSTS[backend] });
  });

  test(`draws shadows with ${backend}, and counts them`, { timeout: 30_000 }, async () => {
    assert.equal(await reportOf(SHADOWS(backend)), 1);
  });
}
