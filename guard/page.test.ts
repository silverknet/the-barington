import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';
import { withPage } from './browser.ts';

for (const backend of ['webgl', 'webgpu']) {
  test(`the page runs with 2,000 units on ${backend}`, { timeout: 60_000 }, async () => {
    const server = await createServer({ root: join(import.meta.dirname, '..'), logLevel: 'error', server: { port: 0 } });
    await server.listen();
    try {
      const url = `${server.resolvedUrls?.local[0]}?backend=${backend}`;
      const text = await withPage({ url, visible: false, uncapped: false }, async (page, errors) => {
        await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 30_000 }).catch(() => assert.fail(errors.join('\n') || 'no numbers appeared'));
        assert.deepEqual(errors, []);
        return page.locator('pre').innerText();
      });
      assert.match(text, /2,000 units/);
    } finally {
      await server.close();
    }
  });
}
