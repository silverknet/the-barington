import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';
import { withPage, type BrowserOptions } from './browser.ts';

const root = join(import.meta.dirname, '..');

/** Opens a page of the game and hands over its text once there is some. */
async function read(path: string, options: Pick<BrowserOptions, 'withoutWebGpu'>): Promise<{ text: string; errors: readonly string[] }> {
  const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
  await server.listen();
  try {
    const url = `${server.resolvedUrls?.local[0]}${path}`;
    return await withPage({ url, visible: false, uncapped: false, ...options }, async (page, errors) => {
      await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 30_000 }).catch(() => assert.fail(errors.join('\n') || 'no numbers appeared'));
      return { text: await page.locator('pre').innerText(), errors: [...errors] };
    });
  } finally {
    await server.close();
  }
}

for (const backend of ['webgl', 'webgpu']) {
  test(`the page runs with 2,000 units on ${backend}`, { timeout: 60_000 }, async () => {
    const { text, errors } = await read(`?backend=${backend}`, {});
    assert.deepEqual(errors, []);
    assert.match(text, /2,000 units/);
  });
}

for (const [backend, withoutWebGpu] of [['webgpu', false], ['webgl', true]] as const) {
  test(`the battle runs on ${backend}`, { timeout: 60_000 }, async () => {
    const { text, errors } = await read('battle.html?units=100', { withoutWebGpu });
    assert.deepEqual(errors, []);
    assert.match(text, new RegExp(`^${backend}\n`));
    assert.match(text, /100 units/);
  });
}
