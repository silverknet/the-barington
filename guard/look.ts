import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { withPage } from './browser.ts';

/**
 * Pictures of the knight as the game draws him, for an agent to look at: one sheet with every side. The sheet from before stays next to it.
 * Another moment: npm run look swing 0.4
 */
const root = join(import.meta.dirname, '..'), folder = join(root, 'tools/gen/look');
const SIDES = ['Front', 'Side', 'Back', 'Head', 'In battle'];
/** Milliseconds until the lens has found the knight. */
const SETTLES = 900;
const [movement = 'ready', moment = '0'] = process.argv.slice(2);

const server = await createServer({ root, logLevel: 'silent', server: { port: 0 } });
await server.listen();
try {
  await withPage({ url: `${server.resolvedUrls?.local[0]}character.html?${new URLSearchParams({ movement, moment, pace: '0' })}`, visible: false, uncapped: false }, async (page, errors) => {
    await page.waitForFunction(`document.querySelector('pre').textContent.includes('version')`, undefined, { timeout: 30_000 }).catch(() => { throw new Error(errors.join('\n') || 'the knight did not appear'); });
    const box = await page.locator('canvas').boundingBox();
    if (!box) throw new Error('the page has no picture');
    const clip = { x: box.x + box.width / 2 - box.height * 0.4, y: box.y, width: box.height * 0.8, height: box.height };
    const pictures: string[] = [];
    for (const side of SIDES) {
      await page.getByRole('button', { name: side, exact: true }).click();
      await page.waitForTimeout(SETTLES);
      pictures.push((await page.screenshot({ clip })).toString('base64'));
    }
    if (errors.length) throw new Error(errors.join('\n'));
    await page.setViewportSize({ width: 1000, height: 640 });
    await page.setContent(`<body style="margin:0;background:#1b1f24;display:flex;flex-wrap:wrap">${pictures.map((data) => `<img width="333" src="data:image/png;base64,${data}">`).join('')}`);
    mkdirSync(folder, { recursive: true });
    const sheet = join(folder, 'now.png');
    if (existsSync(sheet)) renameSync(sheet, join(folder, 'before.png'));
    writeFileSync(sheet, await page.screenshot({ fullPage: true }));
    console.log(`${movement} at ${moment}: ${sheet}`);
  });
} finally {
  await server.close();
}
