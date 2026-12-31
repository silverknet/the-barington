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

for (const backend of ['webgl', 'webgpu']) {
  test(`draws with ${backend} in a real browser`, { timeout: 30_000 }, async () => {
    const server = await createServer({
      root: `${import.meta.dirname}/..`,
      logLevel: 'error',
      server: { port: 0 },
      plugins: [{ name: 'page', configureServer: (dev) => { dev.middlewares.use('/draw', (_request, response) => {
        void dev.transformIndexHtml('/draw', PAGE(backend)).then((html) => { response.setHeader('content-type', 'text/html'); response.end(html); });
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
      const result: unknown = JSON.parse(await page.title());
      assert.deepEqual(result, { size: [400, 200], aspect: 2, middle: [255, 0, 0], corner: [0, 0, 255], honest: true, drawCalls: 1, triangles: 12 });
    } finally {
      await browser.close();
      await server.close();
    }
  });
}
