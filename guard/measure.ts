import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { withPage } from './browser.ts';

/**
 * Compares WebGL and WebGPU on this machine in about a minute. Works the graphics card hard, so leave the computer alone.
 * Another unit count: npm run measure 10000
 * The battle, with a browser that lacks WebGPU as "webgl": npm run measure battle 2000
 */
const BACKENDS = ['webgl', 'webgpu'] as const;
const [scene, count] = process.argv[2] === 'battle' ? ['battle', process.argv[3]] as const : ['units', process.argv[2]] as const;
const units = Number(count ?? 2000);
/** The battle warms up until the armies have met, so it gets fewer rounds. */
const { page: path, rounds: ROUNDS, warmUpMs: WARM_UP_MS } = { units: { page: 'units.html', rounds: 3, warmUpMs: 1000 }, battle: { page: 'battle.html', rounds: 2, warmUpMs: 5000 } }[scene];
const MEASURE_MS = 1500;
/** Stops everything, Chrome included, if something hangs. */
const LONGEST_MS = 90_000;

interface Frames {
  readonly average: number;
  /** One frame in a hundred is slower than this. */
  readonly slow: number;
  readonly hud: string;
}

/** Runs in the page. */
const COLLECT = `new Promise((done) => {
  const times = [];
  let start, previous;
  // The browser's own time of each frame. Reading the clock here would also count the work done before it.
  const frame = (now) => {
    if (previous !== undefined) times.push(now - previous);
    start ??= now;
    previous = now;
    if (now - start < ${MEASURE_MS}) return requestAnimationFrame(frame);
    const average = (now - start) / times.length;
    times.sort((a, b) => a - b);
    done({ average, slow: times[Math.floor(times.length * 0.99)], hud: document.querySelector('pre').innerText });
  };
  requestAnimationFrame(frame);
})`;

const median = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? NaN;
const cell = (value: string | number) => String(value).padEnd(13);

/** How hot macOS says it is: 0 normal, 1 warm, 2 hot, 3 critical. Other systems count as normal. */
function heat(): number {
  if (process.platform !== 'darwin') return 0;
  const script = 'ObjC.import("Foundation"); $.NSProcessInfo.processInfo.thermalState';
  return Number(spawnSync('osascript', ['-l', 'JavaScript', '-e', script], { encoding: 'utf8' }).stdout);
}

/** A hot or busy computer gives wrong numbers, and more work would only make it hotter. */
function stopIfStrained(): void {
  const load = loadavg()[0] ?? 0;
  if (heat() >= 2) throw new Error('Stopped: the computer is hot. Let it cool down first.');
  if (load > availableParallelism()) throw new Error(`Stopped: the computer is busy (load ${load.toFixed(0)}, limit ${availableParallelism()}). Try again when it is calm.`);
}

stopIfStrained();
setTimeout(() => { console.error('Stopped: took too long.'); process.exit(1); }, LONGEST_MS).unref();

const root = join(import.meta.dirname, '..');
const outDir = mkdtempSync(join(tmpdir(), 'barington-'));
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, rolldownOptions: { input: [join(root, 'units.html'), join(root, 'battle.html')] } } });
const server = await preview({ root, logLevel: 'error', preview: { port: 0 }, build: { outDir } });

const measure = (backend: string, uncapped: boolean) => {
  stopIfStrained();
  return withPage({ url: `${server.resolvedUrls?.local[0]}${path}?backend=${backend}&units=${units}`, visible: true, uncapped, withoutWebGpu: scene === 'battle' && backend === 'webgl' }, async (page) => {
    await page.waitForFunction(`document.querySelector('pre').textContent !== ''`, undefined, { timeout: 10_000 });
    await page.waitForTimeout(WARM_UP_MS);
    const frames = await page.evaluate<Frames>(COLLECT);
    if (!frames.hud.startsWith(`${backend}\n`)) throw new Error(`${backend} is not available here`);
    return frames;
  });
};

try {
  console.log(`Heat at the start: ${heat()} of 3.`);
  console.log('Milliseconds. "Our code" and "slowest 1%" at the display\'s rate, "uncapped" is the average frame with no limit.');
  console.log(['units', 'backend', 'our code', 'slowest 1%', 'uncapped'].map(cell).join(''));
  const results = new Map(BACKENDS.map((backend) => [backend, { work: [] as number[], slow: [] as number[], uncapped: [] as number[] }]));
  for (let round = 0; round < ROUNDS; round++) {
    // Alternating keeps heat and background work from favouring one side.
    for (const backend of round % 2 ? BACKENDS.toReversed() : BACKENDS) {
      const normal = await measure(backend, false);
      const fast = await measure(backend, true);
      const own = results.get(backend);
      own?.work.push(Number(/([\d.]+) ms in our code/.exec(normal.hud)?.[1]));
      own?.slow.push(normal.slow);
      own?.uncapped.push(fast.average);
    }
  }
  for (const [backend, { work, slow, uncapped }] of results) {
    console.log([units, backend, ...[work, slow, uncapped].map((values) => median(values).toFixed(1))].map(cell).join(''));
  }
  console.log(`Heat at the end: ${heat()} of 3.`);
} finally {
  await server.close();
  rmSync(outDir, { recursive: true });
}
