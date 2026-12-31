import { chromium, type Page } from 'playwright-core';

export interface BrowserOptions {
  readonly url: string;
  readonly visible: boolean;
  /** Draw as fast as possible instead of at the display's rate. */
  readonly uncapped: boolean;
  /** Pretend to be a browser without WebGPU. */
  readonly withoutWebGpu?: boolean;
}

/** Lets machines without a graphics card, such as GitHub's, draw in software. */
const SOFTWARE = '--enable-unsafe-swiftshader';
const UNCAPPED = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

/** Opens the page in a fresh Chrome, runs `use`, and always closes Chrome again. */
export async function withPage<T>({ url, visible, uncapped, withoutWebGpu = false }: BrowserOptions, use: (page: Page, errors: readonly string[]) => Promise<T>): Promise<T> {
  const browser = await chromium.launch({ channel: 'chrome', headless: !visible, args: [SOFTWARE, ...(uncapped ? UNCAPPED : [])] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    if (withoutWebGpu) await page.addInitScript(`Object.defineProperty(navigator, 'gpu', { value: undefined })`);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(url);
    return await use(page, errors);
  } finally {
    await browser.close();
  }
}
