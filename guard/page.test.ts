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

test('the sliders change the battle while it runs, and are remembered', { timeout: 60_000 }, async () => {
  const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
  await server.listen();
  try {
    await withPage({ url: `${server.resolvedUrls?.local[0]}battle.html?units=2`, visible: false, uncapped: false }, async (page, errors) => {
      /** How many bytes of a small piece of ground change between two pictures of it. Knights are not there. */
      const ground = async () => { await page.waitForTimeout(300); return (await page.screenshot({ clip: { x: 200, y: 700, width: 40, height: 40 } })).toString('base64'); };
      const slider = (label: string) => page.locator('label', { hasText: label }).locator('input');
      await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 30_000 });
      const before = await ground();
      await slider('Green').fill('#a04040');
      const red = await ground();
      assert.notEqual(red, before);
      await slider('Strength').fill('1');
      const tinted = await ground();
      assert.notEqual(tinted, red);
      await slider('Post effects').uncheck();
      assert.notEqual(await ground(), tinted);
      await slider('Post effects').check();
      assert.equal(await ground(), tinted);
      await slider('Ambient light').fill('0');
      const dark = await ground();
      assert.notEqual(dark, tinted);
      await slider('Sunlight').fill('6');
      assert.notEqual(await ground(), dark);
      await page.reload();
      await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 30_000 });
      assert.equal(await slider('Green').inputValue(), '#a04040');
      assert.deepEqual(errors, []);
    });
  } finally {
    await server.close();
  }
});
