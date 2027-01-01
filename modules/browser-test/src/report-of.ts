import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import type { ReportOf } from './contract.ts';

/** Lets machines without a graphics card, such as GitHub's, draw in software. */
const ARGS: readonly string[] = Object.freeze(['--enable-unsafe-swiftshader']);

/** The title tells us that the page is done. An icon that is not there would count as an error. */
const pageWith = (script: string) => `<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module">
  const canvas = document.querySelector('canvas');
  const report = (value) => { document.title = JSON.stringify(value); };
  ${script}
</script>`;

export const reportOf: ReportOf = async ({ folder, script }) => {
  const server = await createServer({
    root: folder, logLevel: 'silent', server: { port: 0 },
    plugins: [{ name: 'page', configureServer: (dev) => { dev.middlewares.use('/draw', (_request, response) => {
      void dev.transformIndexHtml('/draw', pageWith(script)).then((ready) => { response.setHeader('content-type', 'text/html'); response.end(ready); });
    }); } }],
  });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', args: [...ARGS] });
  try {
    const page = await browser.newPage();
    const errors: string[] = [], failed = Promise.withResolvers<void>();
    const fail = (message: string) => { errors.push(message); failed.resolve(); };
    page.on('pageerror', ({ message }) => fail(message));
    page.on('console', (message) => { if (message.type() === 'error') fail(message.text()); });
    await page.goto(`${server.resolvedUrls?.local[0]}draw`);
    // An error usually means that there will be no report, so we do not wait for one.
    await Promise.race([failed.promise, page.waitForFunction('document.title !== ""', undefined, { timeout: 20_000 }).catch(() => fail('the page reported nothing'))]);
    if (errors.length) throw new Error(errors.join('\n'));
    const report: unknown = JSON.parse(await page.title());
    return report;
  } finally {
    await browser.close();
    await server.close();
  }
};
