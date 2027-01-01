import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

/**
 * Looks at the ground from straight above, 240 pixels wide, in light that shows its colours as they are.
 * Works with brightness between 0 and 1, where mixing two colours means taking the average.
 */
const PAGE = (forceWebGL: boolean) => `
  import { AmbientLight, Color, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createMeadow } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL}, antialias: false });
  await renderer.init();
  renderer.setSize(240, 240, false);
  const copy = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }).getContext('2d', { willReadFrequently: true });
  const palette = { sky: '#a0c0e0', ground: '#609040', sun: '#ffffff', shade: '#8090a0', teams: [] };
  const plain = { earth: '#906040', strokes: 0, strokeLength: 4, bare: 0, spotSize: 6, softness: 0.3 };
  const meadow = createMeadow({ palette, painting: plain });
  const scene = new Scene();
  scene.add(meadow.object, new AmbientLight('white', Math.PI));

  const camera = new PerspectiveCamera(Math.atan(0.5) * 360 / Math.PI, 1, 0.1, 3000);
  camera.up.set(0, 0, -1);
  const straight = (value) => new Color().setRGB(value / 255, 0, 0, 'srgb').r;
  /** Every pixel of a square of this many metres, as three numbers. */
  const look = (painting, metres, x = 0, colours = palette) => {
    meadow.paint({ palette: colours, painting: { ...plain, ...painting } });
    camera.position.set(x, metres, 0);
    camera.lookAt(x, 0, 0);
    renderer.render(scene, camera);
    copy.drawImage(canvas, 0, 0);
    const { data } = copy.getImageData(0, 0, 240, 240);
    return Array.from({ length: 240 * 240 }, (_, i) => [0, 1, 2].map((channel) => straight(data[i * 4 + channel])));
  };
  const parts = (colour) => new Color(colour).toArray();
  const green = parts(palette.ground), brown = parts(plain.earth);
  const furthest = (pixels, from) => Math.max(...pixels.map((pixel) => Math.max(...pixel.map((value, i) => Math.abs(value - from[i])))));
  const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  /** How brown a pixel is, from 0 to 1, and how far its colour is from any mix of the two. */
  const along = brown.map((value, i) => value - green[i]), long = along.reduce((sum, value) => sum + value * value, 0);
  const mixOf = (pixel) => {
    const share = pixel.reduce((sum, value, i) => sum + (value - green[i]) * along[i], 0) / long;
    return { share, off: Math.max(...pixel.map((value, i) => Math.abs(value - green[i] - along[i] * share))) };
  };

  const even = furthest(look({}, 60), green);
  const blue = furthest(look({}, 60, 0, { ...palette, ground: '#4060b0' }), parts('#4060b0'));
  const strokes = look({ strokes: 0.3 }, 20).map((pixel) => pixel.map((value, i) => value / green[i]));
  const lightest = strokes.map(([, lighter]) => lighter).sort((a, b) => a - b);

  const spots = [0.1, 0.35].map((bare) => look({ bare }, 400).map(mixOf));
  /** Share of the pixels that are neither green nor brown. */
  const between = [0, 1].map((softness) => average(look({ bare: 0.3, softness }, 60).map(mixOf).map(({ share }) => Number(share > 0.1 && share < 0.9))));
  const sizes = [4, 16].map((spotSize) => {
    const pixels = look({ bare: 0.3, spotSize }, 200).map(mixOf);
    return pixels.filter(({ share }, i) => i % 240 > 0 && (share > 0.5) !== (pixels[i - 1].share > 0.5)).length;
  });

  const painted = { strokes: 0.3, bare: 0.3 };
  const first = look(painted, 24), second = look(painted, 24, 2);
  const apart = (moved) => average(first.map((pixel, i) => i % 240 >= 20 ? Math.abs(pixel[1] - second[i - moved][1]) : 0));

  report({
    evenGreen: even < 0.02, anyColour: blue < 0.02,
    strokesAreLighter: lightest[0] > 0.97 && lightest.at(-1) > 1.15 && lightest.at(-1) < 1.35 && average(lightest) > 1.03,
    strokesKeepTheColour: strokes.every(([red, green, blue]) => Math.abs(red / green - 1) < 0.08 && Math.abs(blue / green - 1) < 0.12),
    bare: spots.map((pixels) => Math.round(average(pixels.map(({ share }) => share)) * 20) / 20),
    onlyTwoColours: spots.flat().every(({ off }) => off < 0.02),
    softerIsWider: between[1] > between[0] * 2 && between[0] < 0.05,
    biggerIsFewer: sizes[0] > sizes[1] * 2,
    staysPut: apart(20) < apart(0) / 4,
  });
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`paints one colour with lighter strokes and bare spots, with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await reportOf({ folder: `${import.meta.dirname}/..`, script: PAGE(forceWebGL) }), {
      evenGreen: true, anyColour: true, strokesAreLighter: true, strokesKeepTheColour: true, bare: [0.1, 0.35], onlyTwoColours: true, softerIsWider: true, biggerIsFewer: true, staysPut: true,
    });
  });
}
