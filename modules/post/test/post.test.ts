import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';
import { grade, type Rgb } from '@barington/grading';
import type { Colours, Filter } from '@barington/style';
import budget from '../budget.json' with { type: 'json' };

const folder = `${import.meta.dirname}/..`;
const PLAIN: Colours = {
  exposure: 0, temperature: 6500, tint: 0, shadows: '#808080', lights: '#808080', strength: 0, vividness: 1, look: 'none', view: 'standard', gamma: 1,
  curves: { all: [], red: [], green: [], blue: [] },
};
const OFF: Filter = {
  colours: PLAIN, glow: { strength: 0, size: 0.5, threshold: 1 }, occlusion: { strength: 0, radius: 0.5 }, focus: { blur: 0, depth: 0.1, seconds: 0.3, swing: 0, sparkle: 0 },
  lens: { sharpness: 0, fringe: 0, vignette: 0, grain: 0 },
};

/** A picture of 240 by 120 pixels, and helpers to fill it and to look at it. Twelve metres high at ten metres, so there a metre is ten pixels. */
const SETUP = (forceWebGL: boolean) => `
  import { BoxGeometry, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createPost } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.info.autoReset = false;
  let WIDE = 240, HIGH = 120;
  renderer.setSize(WIDE, HIGH, false);
  const off = ${JSON.stringify(OFF)};
  const scene = new Scene();
  scene.background = new Color(0, 0, 0);
  const camera = new PerspectiveCamera(Math.atan(0.6) * 360 / Math.PI, 2, 0.1, 500);
  camera.position.z = 10;
  /** A box that shines with this much light. Its middle and its sizes are in metres. */
  const box = ([x, y, z], [wide, high, deep], light) => {
    const one = new Mesh(new BoxGeometry(wide, high, deep), new MeshBasicMaterial({ color: new Color(...(Array.isArray(light) ? light : [light, light, light])), toneMapped: false }));
    one.position.set(x, y, z);
    scene.add(one);
    return one;
  };
  const copy = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }).getContext('2d', { willReadFrequently: true });
  const resize = (wide, high) => {
    [WIDE, HIGH] = [wide, high];
    Object.assign(copy.canvas, { width: wide, height: high });
    renderer.setSize(wide, high, false);
    camera.aspect = wide / high;
    camera.updateProjectionMatrix();
  };
  const post = createPost({ renderer, filter: off });
  let data, calls;
  const draw = (change = {}, seconds = 1 / 60) => {
    post.set({ ...off, ...change });
    renderer.info.reset();
    post.draw(scene, camera, seconds);
    calls = renderer.info.render.drawCalls;
    copy.drawImage(canvas, 0, 0);
    data = copy.getImageData(0, 0, WIDE, HIGH).data;
  };
  /** The colour this many metres from the middle, in the plane ten metres away. */
  const at = (x, y = 0) => { const metre = HIGH / 12, i = (Math.round(HIGH / 2 - y * metre) * WIDE + Math.round(WIDE / 2 + x * metre)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const spread = (list) => Math.max(...list) - Math.min(...list);
  const row = (from, to, y = 0) => Array.from({ length: Math.round((to - from) * 10) }, (_, i) => at(from + i / 10, y)[1]);
  /** True, or else the numbers that are wrong. */
  const check = (fine, ...numbers) => fine || numbers.join(' ');
`;

const SHOWN: readonly Colours[] = [
  PLAIN,
  { ...PLAIN, exposure: 0.5, vividness: 1.3, view: 'agx', look: 'punchy' },
  { ...PLAIN, temperature: 4800, tint: 20, shadows: '#4030c0', lights: '#ffd080', strength: 0.6, view: 'filmic', gamma: 1.2, curves: { all: [[0, 0.1], [0.5, 0.4], [1, 1]], red: [], green: [], blue: [[0, 0], [1, 0.8]] } },
];
const LIGHT: readonly Rgb[] = [[0, 0, 0], [0.02, 0.02, 0.02], [0.18, 0.18, 0.18], [0.16, 0.33, 0.06], [0.6, 0.06, 0.05], [0.05, 0.16, 0.5], [2, 1.5, 0.8]];

const COLOURS = `
  const light = ${JSON.stringify(LIGHT)};
  light.forEach((one, i) => box([(i - 3) * 2, 0, 0], [1.6, 2, 0.01], one));
  const wanted = ${JSON.stringify(SHOWN.map((colours) => LIGHT.map((light) => grade(colours, light).map((value) => Math.round(value * 255)))))};
  const wrong = [];
  ${JSON.stringify(SHOWN)}.forEach((colours, round) => {
    draw({ colours });
    light.forEach((_, i) => {
      const seen = at((i - 3) * 2), goal = wanted[round][i];
      if (seen.some((value, part) => Math.abs(value - goal[part]) > 4)) wrong.push('round ' + round + ': ' + seen + ' and not ' + goal);
    });
  });
  report(wrong);
`;

const COSTS = `
  box([0, 0, 0], [2, 2, 2], 3);
  const costs = {}, count = (name, change) => { draw(change); costs[name] = calls - 1; };
  const glow = { ...off.glow, strength: 0.5 }, occlusion = { ...off.occlusion, strength: 0.5 }, focus = { ...off.focus, blur: 0.5 };
  count('off');
  count('glow', { glow });
  count('occlusion', { occlusion });
  count('focus', { focus });
  count('all', { glow, occlusion, focus, lens: { sharpness: 0.5, fringe: 0.5, vignette: 0.5, grain: 0.5 } });
  count('offAgain');
  report(costs);
`;

const GLOW = `
  box([0, 0, 0], [2, 2, 0.01], 6);
  box([-8, 0, 0], [2, 2, 0.01], 0.6);
  const near = 1.6, far = 5;
  draw();
  const dark = at(near)[1];
  draw({ glow: { strength: 0.3, size: 0.2, threshold: 1 } });
  const small = [at(near)[1], at(far)[1]], dim = at(-8 - near)[1];
  draw({ glow: { strength: 0.3, size: 1, threshold: 1 } });
  const wide = [at(near)[1], at(far)[1]];
  draw({ glow: { strength: 0.9, size: 0.2, threshold: 1 } });
  const strong = at(near)[1];
  draw({ glow: { strength: 0.9, size: 0.2, threshold: 0 } });
  const all = at(-8 - near)[1];
  report({
    spillsOver: check(dark === 0 && small[0] > 20 && small[0] > small[1] + 10, dark, ...small), stronger: check(strong > small[0] + 15, strong, small[0]),
    sizeReachesFurther: check(wide[1] > small[1] + 5, wide[1], small[1]), onlyBright: check(dim <= 2, dim), thresholdCounts: check(all > dim + 5, all, dim),
  });
`;

const OCCLUSION = `
  // A wall, a post that touches it, and a board that floats far in front of it.
  const wall = box([0, 0, -1], [60, 60, 2], 0.5), others = [box([-4, 0, 0.5], [1, 30, 1], 0.5), box([6, 0, 5], [0.6, 30, 0.1], 0.5)];
  draw();
  const open = at(1)[1];
  const shade = (occlusion) => { draw({ occlusion }); return { corner: at(-3.3)[1], further: at(-2.4)[1], open: at(1)[1], beside: at(7.3)[1], noise: spread(row(0, 2)) }; };
  const normal = shade({ strength: 1, radius: 1 }), half = shade({ strength: 0.5, radius: 1 }), wide = shade({ strength: 1, radius: 3 });
  scene.remove(...others);
  wall.rotation.x = -1;
  const slanted = shade({ strength: 1, radius: 1 });
  report({
    darkensCorners: check(normal.corner < open - 20, normal.corner, open), stronger: check(half.corner > normal.corner + 8, half.corner, normal.corner),
    leavesOpenPlaces: check(Math.abs(normal.open - open) <= 4 && normal.noise <= 4, normal.open, open, normal.noise),
    radiusReachesFurther: check(wide.further < normal.further - 8, wide.further, normal.further), noHaloes: check(normal.beside > open - 8, normal.beside, open),
    leavesSlopes: check(Math.abs(slanted.open - open) <= 4 && slanted.noise <= 4, slanted.open, open, slanted.noise),
  });
`;

const FOCUS = `
  // Stripes ten metres away in the middle, and the same stripes, looking just as wide, much further and much nearer.
  const stripes = (x, z) => { const scale = (10 - z) / 10; for (let i = -5; i < 5; i++) box([(x + i * 0.6) * scale, 0, z], [0.3 * scale, 8 * scale, 0.01], 1); };
  stripes(0, 0);
  stripes(-8, -50);
  stripes(8, 8);
  const contrast = (x) => spread(row(x - 1.5, x + 1.5));
  const settle = (focus) => { for (let i = 0; i < 40; i++) draw({ focus: { ...off.focus, ...focus } }); return [0, -8, 8].map(contrast); };
  draw();
  const before = [0, -8, 8].map(contrast), sharp = settle({ blur: 1, depth: 0.1 }), slight = settle({ blur: 0.15, depth: 0.1 }), deep = settle({ blur: 1, depth: 0.5 });
  // The middle is now what is far away, so that becomes sharp.
  camera.position.x = -8 * 6;
  const moved = settle({ blur: 1, depth: 0.1 })[0];
  report({
    middleStaysSharp: check(sharp[0] > before[0] * 0.95, sharp[0], before[0]), farIsBlurred: check(sharp[1] < before[1] * 0.4, sharp[1], before[1]), nearIsBlurred: check(sharp[2] < before[2] * 0.4, sharp[2], before[2]),
    lessIsLess: check(slight[1] > sharp[1] + 30, slight[1], sharp[1]), followsTheMiddle: check(moved > before[0] * 0.9, moved, before[0]), depthKeepsSharp: check(deep[1] > before[1] * 0.95 && deep[2] > before[2] * 0.95, ...deep, ...before),
  });
`;

/** Lights that are far out of focus, in a picture this high. Everything is measured in light, not in what the screen shows. */
const DISCS = (high: number) => `
  resize(${high}, ${high});
  // The widest blur is 2.8 hundredths of the height, here in metres at ten metres.
  const RADIUS = 0.028 * 12, pixel = 12 / HIGH, light = (x, y = 0) => { const value = at(x, y)[1] / 255; return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; };
  // With no depth at all, this lens blurs the widest from twenty times as far, and from ten times as near.
  const focus = { ...off.focus, blur: 1, depth: 0 }, settle = (more) => { for (let i = 0; i < 3; i++) draw({ focus: { ...focus, ...more } }, 1); };
  // Something dark to focus on. The light is twenty times as far away, and a quarter as wide as its blur.
  box([0, 0, 0], [1, 1, 0.01], 0);
  const side = RADIUS / 2, strength = 3.5, far = box([0, 0, -190], [side * 20, side * 20, 0.01], strength);
  const place = (x) => { far.position.x = x * 20; };
  /** Light in the disc at this distance from its middle, in sixteen directions. */
  const ring = (x, distance) => Array.from({ length: 16 }, (_, i) => light(x + Math.cos(i * Math.PI / 8) * distance, Math.sin(i * Math.PI / 8) * distance));
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length, wobble = (list) => spread(list) / mean(list);
  place(3);
  settle();
  const inside = [0, 0.25, 0.5].flatMap((share) => ring(3, RADIUS * share)), outside = ring(3, RADIUS * 1.6);
  const expected = strength * side * side / (Math.PI * RADIUS * RADIUS);
  // How far the disc reaches in sixteen directions, to where half of its light is left.
  const reaches = Array.from({ length: 16 }, (_, i) => { let distance = 0; while (distance < RADIUS * 2 && light(3 + Math.cos(i * Math.PI / 8) * distance, Math.sin(i * Math.PI / 8) * distance) > mean(inside) / 2) distance += pixel / 4; return distance / RADIUS; });
  // The same light a little further each time, less than a pixel of any picture inside the effect.
  const middles = [], sums = [];
  for (let i = 0; i < 8; i++) {
    place(3 + i * pixel * 0.75);
    settle();
    middles.push(light(3 + i * pixel * 0.75));
    let sum = 0;
    for (let x = 3 - RADIUS * 2; x < 3 + RADIUS * 2.2; x += pixel) for (let y = -RADIUS * 2; y < RADIUS * 2; y += pixel) sum += light(x, y);
    sums.push(sum);
  }
  settle({ sparkle: 1 });
  const sparkling = light(3 + 7 * pixel * 0.75);
  // Half as blurred, all of its light is on a quarter of the place. What is behind it is still blurred the widest.
  scene.remove(far);
  const middle = box([3 * 1.907, 0, -9.07], [side * 1.907, side * 1.907, 0.01], 1.5);
  settle();
  const small = mean([0, 0.15].flatMap((share) => ring(3, RADIUS * share))), smallExpected = 1.5 * side * side / (Math.PI * (RADIUS / 2) ** 2);
  // Nearer than the focus, and large: its edge becomes a smooth slope that covers what is behind it, whether that is blurred or sharp.
  scene.remove(middle);
  const bright = box([0.3, 0, 9], [0.2, 0.4, 0.01], 0.8);
  settle();
  const slope = () => Array.from({ length: Math.round(RADIUS * 2.4 / pixel) + 1 }, (_, i) => light(4 - RADIUS * 1.2 + i * pixel));
  const isSlope = (list) => list[0] > 0.7 && list.at(-1) < 0.04 && list[Math.round(list.length * 0.65)] > 0.1 && list.every((value, i) => !i || value < list[i - 1] + 0.01);
  const overBlurred = slope();
  box([0, 0, -0.02], [60, 60, 0.01], 0);
  settle();
  const overSharp = slope();
  // The other way around: something dark in front of a bright wall.
  scene.remove(bright);
  box([0.3, 0, 9], [0.2, 0.4, 0.01], 0);
  box([0, 0, -0.01], [60, 60, 0.01], 0.8);
  settle();
  const darkening = slope().reverse();
  report({
    even: check(wobble(inside) < 0.3, wobble(inside)), round: check(spread(reaches) < 0.2 && Math.abs(mean(reaches) - 1) < 0.15, spread(reaches), mean(reaches)), ends: check(Math.max(...outside) < expected * 0.05, Math.max(...outside), expected),
    keepsItsLight: check(Math.abs(mean(inside) / expected - 1) < 0.35, mean(inside), expected),
    steady: check(wobble(middles) < 0.15 && wobble(sums) < 0.1, wobble(middles), wobble(sums)),
    sparkles: check(sparkling > middles[7] * 1.5, sparkling, middles[7]),
    keepsLessBlurredLight: check(Math.abs(small / smallExpected - 1) < 0.35, small, smallExpected),
    nearSpills: check(isSlope(overBlurred), ...overBlurred.map((value) => value.toFixed(2))), nearSpillsOverSharp: check(isSlope(overSharp), ...overSharp.map((value) => value.toFixed(2))),
    nearDarkens: check(darkening[0] > 0.7 && darkening[Math.round(darkening.length * 0.35)] < 0.7 && darkening.at(-1) < 0.04 && darkening.every((value, i) => !i || value < darkening[i - 1] + 0.01), ...darkening.map((value) => value.toFixed(2))),
  });
`;

const OUTLINES = `
  // A dark and a bright post stand sharp in the middle, far in front of a wall. Next to them, the wall looks as it does elsewhere.
  resize(960, 480);
  box([0, 0, -60], [400, 200, 0.01], [0.1, 0.3, 0.1]);
  box([-1, 0, 0], [0.5, 30, 0.01], [3, 0, 0]);
  box([0, 0, 0], [0.2, 30, 0.01], 0);
  box([1, 0, 0], [0.5, 30, 0.01], 0);
  // Two sharp posts with a gap of four pixels, and one that is only a little out of focus.
  box([3, 0, 0], [0.5, 30, 0.01], 0);
  box([3.6, 0, 0], [0.5, 30, 0.01], 0);
  box([-4 * 1.75, 0, -7.5], [1.6 * 1.75, 50, 0.01], 0);
  // Stripes on the wall, seen through a narrow gap between two thin sharp posts.
  for (let i = -10; i < 10; i++) box([-9 * 7, i * 0.2 * 7, -59.9], [3 * 7, 0.1 * 7, 0.01], 1);
  box([-9.1, 0, 0], [0.1, 30, 0.01], 0);
  box([-8.9, 0, 0], [0.1, 30, 0.01], 0);
  const through = () => spread(Array.from({ length: 40 }, (_, i) => at(-9, (i - 20) / 40)[1]));
  draw();
  const unblurred = through();
  for (let i = 0; i < 3; i++) draw({ focus: { ...off.focus, blur: 1 } }, 1);
  const wall = at(6), pixel = 12 / HIGH, apart = (x) => Math.max(...at(x).map((value, i) => Math.abs(value - wall[i])));
  const beside = [2, 3, 5, 8, 12].map((pixels) => Math.max(apart(-1.25 - pixels * pixel), apart(1.25 + pixels * pixel)));
  const inside = [0.55, 0.45, 0.3, 0].map((x) => Math.max(...at(-4 + x), ...at(-4 - x)));
  report({ noRim: check(Math.max(...beside) <= 6, ...beside), seenThroughGaps: check(apart(3.3) <= 6, apart(3.3)), staysBehind: check(Math.max(...inside) <= 12, ...inside), blurredThroughGaps: check(through() < unblurred * 0.4, through(), unblurred), sharp: check(at(-1)[0] > 250 && at(1)[1] < 5, at(-1)[0], at(1)[1]) });
`;

const TIME = `
  resize(480, 240);
  // What is in the middle changes from ten metres to sixty. At the right, something stands at ninety.
  const stripes = (x, z) => { const scale = (10 - z) / 10; for (let i = -4; i < 4; i++) box([(x + i * 0.8) * scale, 0, z], [0.4 * scale, 8 * scale, 0.01], 1); };
  const near = box([0, 0, 0], [0.8, 0.8, 0.01], 0.2);
  stripes(0, -50);
  stripes(7, -80);
  const contrast = (x) => spread(row(x - 1.2, x + 1.2));
  const change = (more) => { near.visible = true; for (let i = 0; i < 3; i++) draw({ focus: { ...off.focus, blur: 1, ...more } }, 1); near.visible = false; };
  const after = (steps, seconds, more) => { change(more); for (let i = 0; i < steps; i++) draw({ focus: { ...off.focus, blur: 1, ...more } }, seconds / steps); return contrast(0); };
  const blurred = after(1, 0), same = [after(3, 0.15), after(9, 0.15), after(18, 0.15)], sharp = after(60, 1), slow = after(9, 0.15, { seconds: 1.5 });
  const passing = (swing) => { change({ swing }); const seen = []; for (let i = 0; i < 90; i++) { draw({ focus: { ...off.focus, blur: 1, depth: 0, swing } }); seen.push(contrast(7)); } return Math.max(...seen) - seen.at(-1); };
  const straight = passing(0), swinging = passing(1);
  // The very first picture is sharp at once.
  near.visible = false;
  const other = createPost({ renderer, filter: { ...off, focus: { ...off.focus, blur: 1 } } });
  other.draw(scene, camera, 1 / 60);
  copy.drawImage(canvas, 0, 0);
  data = copy.getImageData(0, 0, WIDE, HIGH).data;
  const first = contrast(0);
  report({
    takesTime: check(blurred < sharp * 0.6 && same[1] > blurred + 15 && same[1] < sharp - 5, blurred, same[1], sharp), sameAtEveryRate: check(spread(same) <= 6, ...same),
    slower: check(slow < same[1] - 10, slow, same[1]), swings: check(straight <= 4 && swinging > 12, straight, swinging), startsSharp: check(first > sharp - 5, first, sharp),
  });
`;

const GRADUAL = `
  // Fine stripes far away on a large screen, while the blur grows in small steps: from straight out of the sharp picture to the small one.
  resize(1920, 960 * 2);
  box([0, 0, 0], [1, 1, 0.01], 0);
  for (let i = 0; i < 40; i++) box([(3 + i * 0.05) * 20, 0, -190], [0.025 * 20, 40, 0.01], 1);
  const contrasts = Array.from({ length: 15 }, (_, i) => { for (let n = 0; n < 3; n++) draw({ focus: { ...off.focus, blur: i * 0.01 } }, 1); const line = Array.from({ length: 60 }, (_, x) => at(3.6 + x * 12 / HIGH)[1]); return spread(line); });
  const drops = contrasts.slice(1).map((value, i) => contrasts[i] - value);
  report({ begins: check(contrasts[0] > 240, ...contrasts), ends: check(contrasts.at(-1) < 40, ...contrasts), noJumps: check(Math.max(...drops) < 60 && Math.min(...drops) > -8, ...contrasts) });
`;

const UNDER_BLUR = `
  // A post touches a wall. Both are far behind what is in focus, so their corner is blurred, and still dark.
  box([0, 0, 5], [0.3, 0.3, 0.01], 0);
  box([0, 0, -1], [60, 60, 2], 0.5);
  box([-4, 0, 0.5], [1, 30, 1], 0.5);
  const corner = (blur, strength) => { for (let i = 0; i < 3; i++) draw({ focus: { ...off.focus, blur, depth: 0 }, occlusion: { strength, radius: 1 } }, 1); return at(-3.3)[1]; };
  resize(960, 480);
  const wide = [corner(1, 0), corner(1, 1)];
  const slight = [corner(0.15, 0), corner(0.15, 1)];
  report({ wide: check(wide[1] < wide[0] - 20, ...wide), slight: check(slight[1] < slight[0] - 20, ...slight) });
`;

const MEMORY = `
  box([0, 0, 0], [2, 2, 2], 1);
  const taken = (high) => {
    resize(high * 2, high);
    const other = createPost({ renderer, filter: off });
    other.draw(scene, camera, 0);
    const before = renderer.info.memory.texturesSize;
    other.set({ ...off, focus: { ...off.focus, blur: 1 } });
    other.draw(scene, camera, 0);
    const extra = renderer.info.memory.texturesSize - before;
    other.dispose();
    return extra;
  };
  const small = taken(960), large = taken(1920);
  report(check(small > 0 && large < small * 1.1, small, large));
`;

const LONG_LENS = `
  // The same scene with a lens of 62 degrees and with one of 20, which stands further back so that the middle looks as large.
  const look = (degrees) => {
    const away = 6 / Math.tan(degrees * Math.PI / 360), made = [];
    camera.fov = degrees;
    camera.position.z = away;
    camera.updateProjectionMatrix();
    for (const [x, z] of [[0, 0], [-7, -3], [7, 2.5]]) for (let i = -10; i < 10; i++) { const scale = (away - z) / away; made.push(box([(x + i * 0.3) * scale, 0, z], [0.15 * scale, 8 * scale, 0.01], 1)); }
    for (let i = 0; i < 3; i++) draw({ focus: { ...off.focus, blur: 1, depth: 0 } }, 1);
    scene.remove(...made);
    return [0, -7, 7].map((x) => spread(row(x - 1.2, x + 1.2)));
  };
  resize(960, 480);
  const wide = look(62), long = look(20);
  report({ middle: check(Math.min(wide[0], long[0]) > 245, wide[0], long[0]), blurred: check(Math.max(wide[1], wide[2]) < 235, ...wide), alike: check(Math.abs(wide[1] - long[1]) < 45 && Math.abs(wide[2] - long[2]) < 45, ...wide, ...long) });
`;

const FIELD = `
  // A field seen from above: the higher in the picture, the further away. Every row of stripes looks just as wide.
  resize(960, 480);
  for (const y of [-4, 0, 4]) { const away = 10 / (1 - y / 10), scale = away / 10; box([0, y * scale, 9.95 - away], [6 * scale, scale, 0.01], 0); for (let i = -8; i < 8; i++) box([i * 0.3 * scale, y * scale, 10 - away], [0.15 * scale, scale, 0.01], 1); }
  const look = () => { for (let i = 0; i < 3; i++) draw({ focus: { ...off.focus, blur: 1, depth: 0 } }, 1); return [4, 0, -4].map((y) => spread(row(-1.2, 1.2, y))); };
  const [above, middle, below] = look();
  // Something near reaches into the middle from below, and then fills most of it. The stripes beside it show what the lens does.
  const near = box([0, -0.18, 4], [1, 0.24, 0.01], 0.3), beside = () => (look(), spread(row(1.3, 2.3)));
  const touched = beside();
  near.scale.y = 2;
  const filled = beside();
  report({ sharpMiddle: check(middle > 245, middle), blurred: check(Math.max(above, below) < 200, above, below), alike: check(Math.abs(above - below) <= 20, above, below), staysOnTheField: check(touched > 245, touched), takesWhatFillsTheMiddle: check(filled < 200, filled) });
`;

const LENS = `
  box([0, 0, -1], [60, 60, 0.01], 0.2);
  box([10, 0, 0], [1, 4, 0.01], 0.6);
  box([0, 0, 0], [0.12, 4, 0.01], 0.4);
  const lens = (change) => { draw({ lens: { ...off.lens, ...change } }); };
  const edges = () => row(9, 11).map((_, i) => at(9 + i / 10)).map(([r, , b]) => Math.abs(r - b));
  draw();
  const plain = { corner: at(-11.5, 5.5)[1], middle: at(3)[1], line: at(0)[1], edge: Math.max(...edges()), noise: spread(row(2, 6)) };
  lens({ vignette: 1 });
  const vignette = { corner: at(-11.5, 5.5)[1], middle: at(3)[1] };
  lens({ fringe: 1 });
  const fringe = { edge: Math.max(...edges()), middle: at(0)[0] - at(0)[2] };
  lens({ sharpness: 1 });
  const sharp = { line: at(0)[1], flat: at(3)[1] };
  lens({ grain: 1 });
  const first = row(2, 6), mean = first.reduce((sum, value) => sum + value, 0) / first.length;
  lens({ grain: 1 });
  const second = row(2, 6);
  report({
    vignetteDarkensCorners: check(vignette.corner < plain.corner * 0.75 && Math.abs(vignette.middle - plain.middle) < plain.middle * 0.1, vignette.corner, plain.corner, vignette.middle, plain.middle),
    fringeAtTheSides: check(plain.edge <= 3 && fringe.edge > 15 && Math.abs(fringe.middle) <= 6, plain.edge, fringe.edge, fringe.middle),
    sharperLines: check(sharp.line > plain.line + 4 && Math.abs(sharp.flat - plain.middle) <= 2, sharp.line, plain.line, sharp.flat, plain.middle),
    grainIsFineAndMoves: check(plain.noise <= 2 && spread(first) > 8 && Math.abs(mean - plain.middle) < 3 && first.join() !== second.join(), plain.noise, spread(first), mean, plain.middle),
  });
`;

const LIFE = `
  box([0, 0, 0], [4, 4, 0.01], [0.6, 0.2, 0.1]);
  box([5, 0, 0], [2, 2, 0.01], 4);
  const everything = { glow: { ...off.glow, strength: 0.5 }, occlusion: { ...off.occlusion, strength: 1 }, focus: { ...off.focus, blur: 0.5, sparkle: 0.5 } };
  renderer.render(scene, camera);
  const before = { ...renderer.info.memory };
  draw();
  const plain = [...data].join();
  draw(everything);
  draw();
  const again = [...data].join() === plain;
  // A window that becomes wider shows the same scene, and nothing is stretched.
  canvas.style.width = '480px';
  renderer.setSize(480, HIGH, false);
  camera.aspect = 4;
  camera.updateProjectionMatrix();
  draw(everything);
  const wide = document.createElement('canvas');
  Object.assign(wide, { width: 480, height: HIGH });
  const view = wide.getContext('2d');
  view.drawImage(canvas, 0, 0);
  const inside = view.getImageData(240 + 17, 60, 1, 1).data[0], outside = view.getImageData(240 - 30, 60, 1, 1).data[0];
  post.dispose();
  const after = renderer.info.memory;
  report({ again, resized: check(inside > 100 && outside < 60, inside, outside), freed: check(after.textures <= before.textures, before.textures, after.textures) });
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  const see = (script: string) => reportOf({ folder, script: SETUP(forceWebGL) + script });

  test(`shows the colours that grading works out, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(COLOURS), []);
  });

  test(`glow spills over from what is bright, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(GLOW), { spillsOver: true, stronger: true, sizeReachesFurther: true, onlyBright: true, thresholdCounts: true });
  });

  test(`occlusion darkens corners and nothing else, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(OCCLUSION), { darkensCorners: true, stronger: true, leavesOpenPlaces: true, radiusReachesFurther: true, noHaloes: true, leavesSlopes: true });
  });

  test(`focus blurs what is nearer or further than the middle, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(FOCUS), { middleStaysSharp: true, farIsBlurred: true, nearIsBlurred: true, lessIsLess: true, followsTheMiddle: true, depthKeepsSharp: true });
  });

  for (const high of [480, 1920]) test(`lights out of focus become even discs in a picture of ${high} pixels, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(DISCS(high)), { even: true, round: true, ends: true, keepsItsLight: true, steady: true, sparkles: true, keepsLessBlurredLight: true, nearSpills: true, nearSpillsOverSharp: true, nearDarkens: true });
  });

  test(`what is sharp has a clean outline in front of what is blurred, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(OUTLINES), { noRim: true, seenThroughGaps: true, staysBehind: true, blurredThroughGaps: true, sharp: true });
  });

  test(`the focus takes time, equally long at every frame rate, and can swing past, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(TIME), { takesTime: true, sameAtEveryRate: true, slower: true, swings: true, startsSharp: true });
  });

  test(`blur grows without jumps, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(GRADUAL), { begins: true, ends: true, noJumps: true });
  });

  test(`what is blurred keeps the shade in its corners, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(UNDER_BLUR), { wide: true, slight: true });
  });

  test(`the focus takes the same memory on every screen, with ${name}`, { timeout: 30_000 }, async () => {
    assert.equal(await see(MEMORY), true);
  });

  test(`a longer lens keeps about the same metres sharp, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(LONG_LENS), { middle: true, blurred: true, alike: true });
  });

  test(`a field seen from above is sharp in the middle and equally blurred above and below it, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(FIELD), { sharpMiddle: true, blurred: true, alike: true, staysOnTheField: true, takesWhatFillsTheMiddle: true });
  });

  test(`a lens darkens corners, splits colours, sharpens lines and has grain, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(LENS), { vignetteDarkensCorners: true, fringeAtTheSides: true, sharperLines: true, grainIsFineAndMoves: true });
  });

  test(`effects can come and go, windows can change, and nothing is left behind, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await see(LIFE), { again: true, resized: true, freed: true });
  });
}

test('an effect that is off costs nothing, and all of them together stay within budget', { timeout: 30_000 }, async () => {
  const costs = await reportOf({ folder, script: SETUP(false) + COSTS }), { off, ...limits } = budget.passes;
  assert.ok(costs && typeof costs === 'object');
  const spent = new Map<string, unknown>(Object.entries(costs));
  assert.deepEqual([spent.get('off'), spent.get('offAgain')], [off, off]);
  for (const [name, limit] of Object.entries(limits)) assert.ok(Number(spent.get(name)) > off && Number(spent.get(name)) <= limit, `${name} takes ${String(spent.get(name))} passes, budget is ${limit}`);
});
