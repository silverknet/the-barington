import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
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

test('the start page lists every other page by its name, and its links work', { timeout: 60_000 }, async () => {
  const pages = readdirSync(root).filter((file) => file.endsWith('.html') && file !== 'index.html').sort();
  const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
  await server.listen();
  try {
    await withPage({ url: server.resolvedUrls?.local[0] ?? '', visible: false, uncapped: false }, async (page, errors) => {
      await page.waitForSelector('h2 a', { timeout: 30_000 }).catch(() => assert.fail(errors.join('\n') || 'no links appeared'));
      const names = page.locator('h2 a'), links = page.locator('a');
      const files = new Set<string>(), titles: string[] = [];
      for (const link of await links.all()) files.add(new URL(await link.getAttribute('href') ?? '', page.url()).pathname.slice(1));
      for (const name of await names.all()) titles.push((await name.innerText()).trim());
      assert.deepEqual([...files].sort(), pages);
      assert.equal(new Set(titles).size, pages.length);
      assert.ok(titles.every((title) => title && !title.endsWith('.html')), `a page has no title: ${titles.join(', ')}`);
      await page.getByRole('link', { name: '2,000 knights' }).click();
      await page.waitForURL('**/battle.html?units=2000');
      assert.deepEqual(errors, []);
    });
  } finally {
    await server.close();
  }
});

for (const backend of ['webgl', 'webgpu']) {
  test(`the page runs with 2,000 units on ${backend}`, { timeout: 60_000 }, async () => {
    const { text, errors } = await read(`units.html?backend=${backend}`, {});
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
      // The focus follows the knights, so it would change this piece of ground all the time.
      await slider('Focus blur').fill('0');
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

test('the colour desk repaints the knights and the ground while it runs', { timeout: 60_000 }, async () => {
  const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
  await server.listen();
  try {
    await withPage({ url: `${server.resolvedUrls?.local[0]}colours.html`, visible: false, uncapped: false }, async (page, errors) => {
      await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 30_000 }).catch(() => assert.fail(errors.join('\n') || 'no numbers appeared'));
      /** Shares of the picture that are red, blue and turquoise. */
      const look = async () => {
        await page.waitForTimeout(300);
        const shot = (await page.locator('canvas').first().screenshot({ type: 'png' })).toString('base64');
        const shares: unknown = await page.evaluate(`(async () => {
          const picture = await createImageBitmap(await (await fetch('data:image/png;base64,${shot}')).blob()), copy = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
          copy.drawImage(picture, 0, 0);
          const { data } = copy.getImageData(0, 0, picture.width, picture.height), counts = [0, 0, 0];
          for (let i = 0; i < data.length; i += 4) {
            const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
            if (r > Math.max(g, b) + 40) counts[0]++;
            else if (b > Math.max(r, g) + 40) counts[1]++;
            else if (Math.min(g, b) > r + 40) counts[2]++;
          }
          return counts.map((count) => count / data.length * 4);
        })()`);
        assert.ok(Array.isArray(shares));
        return shares.map(Number);
      };
      const choose = async (name: string, colour: string) => { await page.getByRole('button', { name, exact: true }).click(); await page.getByLabel('Written as').fill(colour); };
      const grown = (before = 1, after = 0) => after > before + 0.002;
      const first = await look();
      await choose('ground', '#a04040');
      const ground = await look();
      assert.ok(ground[0] !== undefined && ground[0] > (first[0] ?? 1) + 0.3, `red ground: ${first.join()} became ${ground.join()}`);
      await choose('steel', '#3030d0');
      const steel = await look();
      assert.ok(grown(ground[1], steel[1]), `blue steel: ${ground.join()} became ${steel.join()}`);
      await choose('team 1', '#20d0d0');
      const team = await look();
      assert.ok(grown(steel[2], team[2]), `a turquoise team: ${steel.join()} became ${team.join()}`);
      assert.deepEqual(errors, []);
    });
  } finally {
    await server.close();
  }
});

test('the character desk shows a new build while it runs, and survives a broken one', { timeout: 60_000 }, async () => {
  const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
  await server.listen();
  try {
    await withPage({ url: 'about:blank', visible: false, uncapped: false }, async (page) => {
      const errors: string[] = [], model = readFileSync(join(root, 'public/gen/knight.glb'));
      page.on('pageerror', (error) => errors.push(error.message));
      let build = 'first', body = model;
      await page.route('**/gen/recipes.json', (route) => route.fulfill({ json: { knight: build } }));
      await page.route('**/gen/knight.glb*', (route) => route.fulfill({ body }));
      const says = (text: string) => page.waitForFunction(`document.querySelector('pre').textContent.includes(${JSON.stringify(text)})`, undefined, { timeout: 30_000 }).catch(async () => assert.fail(`never said "${text}", but: ${await page.locator('pre').innerText()} ${errors.join()}`));
      /** The same only when every pixel is. */
      const picture = async () => { await page.waitForTimeout(1500); return createHash('sha256').update(await page.locator('canvas').screenshot()).digest('hex'); };
      await page.goto(`${server.resolvedUrls?.local[0]}character.html?movement=swing&moment=0.5&pace=0&turn=30`);
      await says('near');
      // The lens needs a moment until it no longer moves at all.
      await page.waitForTimeout(2500);
      const first = await picture();
      assert.equal(await picture(), first, 'the picture should stand still');
      // The same knight without his first 300 triangles.
      const length = model.readUInt32LE(12), facts = JSON.parse(model.toString('utf8', 20, 20 + length));
      const { bufferView, byteOffset = 0 } = facts.accessors[facts.meshes.find(({ name }: { readonly name: string }) => name === 'near').primitives[0].indices];
      [build, body] = ['second', Buffer.from(model)];
      body.fill(0, 28 + length + (facts.bufferViews[bufferView].byteOffset ?? 0) + byteOffset, 28 + length + (facts.bufferViews[bufferView].byteOffset ?? 0) + byteOffset + 1800);
      await page.waitForFunction(`!document.querySelector('button[title^="Compare"]').disabled`, undefined, { timeout: 30_000 });
      const second = await picture();
      assert.notEqual(second, first);
      assert.match(page.url(), /movement=swing&moment=0.5&pace=0&turn=30/);
      await page.keyboard.press('b');
      assert.equal(await picture(), first, 'before is not what it was');
      await page.keyboard.press('b');
      [build, body] = ['third', Buffer.from('half a file')];
      await says('could not be loaded');
      assert.equal(await picture(), second);
      assert.deepEqual(errors, []);
    });
  } finally {
    await server.close();
  }
});
