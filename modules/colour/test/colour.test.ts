import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colourIn, colourOf, confusionsIn, differenceOf, filterFor, lightOf, reviewPalette, see, seenBy, setApart, show, sortPicture, strongestAt, toScreen, write, type Eye } from '@barington/colour';
import type { PaintBox } from '@barington/style';
import budget from '../budget.json' with { type: 'json' };

const EYES: readonly Eye[] = ['everyone', 'without red', 'without green', 'without blue'];
/** Colours from all over, always the same ones. */
const MANY = Array.from({ length: 400 }, (_, i) => `#${((i * 7_919_317 + 40_503) % 0x1000000).toString(16).padStart(6, '0')}`);
const BOX: PaintBox = {
  paints: { steel: '#a9b3bc', brass: '#d6a13a', leather: '#5d3d28', linen: '#efe5cc', ink: '#14171b' },
  leaning: { dark: '#5a4fc0', light: '#fff1d6', strength: 0.3 },
};
const STRAIGHT: PaintBox = { ...BOX, leaning: { ...BOX.leaning, strength: 0 } };
/** By Okabe and Ito, made so that everybody can tell them apart. */
const FOR_EVERYBODY = ['#e69f00', '#56b4e9', '#009e73', '#0072b2', '#d55e00', '#cc79a7'];
const GRASS = '#6f9a48', EARTH = '#86704a';
const near = (one: number, other: number, margin: number) => Math.abs(one - other) <= margin;
/** Degrees between two hues, the short way around. */
const turn = (one: number, other: number) => Math.abs(((one - other) % 360 + 540) % 360 - 180);

test('light and colours on the screen are each other backwards', () => {
  for (const colour of MANY) assert.equal(write(lightOf(colour)), colour);
  assert.ok(lightOf('#808080').every((value) => near(value, 0.2159, 1e-4)), 'by the standard for screens');
  assert.ok(near(toScreen(0.2159), 128 / 255, 1e-4));
  assert.equal(write([2, -1, 0.5]), '#ff00bc');
});

test('knows a colour when it is written as one', () => {
  assert.equal(colourIn('#12ab9f'), '#12ab9f');
  assert.equal(colourIn('#12AB9F'), '#12ab9f');
  for (const other of ['', 'red', '#12ab9', '#12ab9fa', ' #12ab9f', '#12ab9g', 0x12ab9f, null, undefined, ['#12ab9f']]) assert.equal(colourIn(other), undefined, String(other));
});

test('sees what the formulas of Oklab say, and writes it back', () => {
  for (const colour of MANY) assert.equal(show(see(colour)), colour);
  const red = see('#ff0000');
  assert.ok(near(red.strength, 0.2577, 1e-3) && near(red.hue, 29.23, 0.05), JSON.stringify(red));
  assert.ok(near(see('#777777').lightness, 0.5, 5e-3), 'this grey looks halfway between black and white');
  for (const [colour, lightness] of [['#000000', 0], ['#ffffff', 1]] as const) assert.ok(near(see(colour).lightness, lightness, 1e-3));
  for (const grey of ['#202020', '#777777', '#eeeeee']) assert.ok(see(grey).strength < 1e-3);
});

test('a colour that is too strong for a screen keeps its lightness and hue', () => {
  for (let hue = 0; hue < 360; hue += 24) for (const lightness of [0.25, 0.5, 0.8]) {
    const strongest = strongestAt(lightness, hue), shown = see(show({ lightness, strength: 0.5, hue }));
    assert.ok(near(shown.lightness, lightness, 0.01) && turn(shown.hue, hue) < 2.5 && near(shown.strength, strongest, 0.006), `${lightness} ${hue}: ${JSON.stringify(shown)}`);
  }
  for (const lightness of [0, 1]) assert.ok(strongestAt(lightness, 120) < 0.01);
});

test('a colour that is written out stays as it is, and so does a paint by itself', () => {
  assert.equal(colourOf('#123456', BOX), '#123456');
  for (const name of ['steel', 'brass', 'leather', 'linen', 'ink'] as const) assert.equal(colourOf({ of: name, lighter: 0 }, BOX), BOX.paints[name]);
});

test('shades run from black to white in order, whatever the paint', () => {
  for (const box of [BOX, STRAIGHT]) for (const name of ['steel', 'brass', 'leather', 'linen', 'ink'] as const) {
    const ramp = Array.from({ length: 21 }, (_, i) => see(colourOf({ of: name, lighter: i / 10 - 1 }, box)).lightness);
    assert.ok(near(ramp[0] ?? 1, 0, 1e-3) && near(ramp[20] ?? 0, 1, 1e-3));
    // Two neighbours that are nearly black can be the same colour on a screen.
    for (const [i, lightness] of ramp.entries()) assert.ok(i === 0 || (lightness >= (ramp[i - 1] ?? 1) && (i === 1 || lightness > (ramp[i - 2] ?? 1))), `${name} at ${i}`);
  }
});

test('shades lean to one side in the dark and to the other in the light, and only as much as asked', () => {
  const hueOf = (lighter: number, box: PaintBox) => see(colourOf({ of: 'leather', lighter }, box)).hue, own = see(BOX.paints.leather).hue;
  const { dark, light } = BOX.leaning;
  for (const [lighter, goal] of [[-0.5, see(dark).hue], [0.5, see(light).hue]] as const) {
    assert.ok(turn(hueOf(lighter, STRAIGHT), own) < 3);
    assert.ok(turn(hueOf(lighter, BOX), goal) < turn(own, goal) - 2, `${lighter} leans towards ${goal}`);
  }
  for (const lighter of [-0.6, 0.6]) assert.ok(see(colourOf({ of: 'steel', lighter }, BOX)).strength < 0.03, 'what is nearly grey stays nearly grey');
});

test('shades of one steel come as close to the armour that was mixed by hand as an eye can tell', () => {
  for (const [lighter, mixed] of [[-0.16, '#8a959f'], [-0.31, '#6d7882'], [0.55, '#d5dde4'], [-0.08, '#98a4af'], [-0.42, '#5b636b']] as const) {
    const difference = differenceOf(colourOf({ of: 'steel', lighter }, BOX), mixed, 'everyone');
    assert.ok(difference < 4, `${mixed} is off by ${difference}`);
  }
});

test('differences are the same both ways, and 100 from black to white', () => {
  for (const eye of [...EYES, 'in grey'] as const) {
    assert.ok(near(differenceOf('#000000', '#ffffff', eye), 100, 0.1), eye);
    assert.equal(differenceOf(GRASS, GRASS, eye), 0);
    assert.equal(differenceOf(GRASS, EARTH, eye), differenceOf(EARTH, GRASS, eye));
  }
});

test('knows what other eyes see', () => {
  // By the numbers of Viénot, Brettel and Mollon from 1999.
  assert.equal(seenBy('#ff0000', 'without red'), '#5e5e0d');
  assert.equal(seenBy('#ff0000', 'without green'), '#939300');
  assert.equal(seenBy('#123456', 'everyone'), '#123456');
  for (const eye of EYES) assert.ok(differenceOf(seenBy('#808080', eye), '#808080', 'everyone') < 1.5, `${eye} see grey as grey`);
  assert.ok(differenceOf('#b8433a', GRASS, 'everyone') > 60 && differenceOf('#b8433a', GRASS, 'without green') < 15, 'a red that disappears on grass');
  assert.ok(differenceOf('#3f6fae', GRASS, 'without blue') < differenceOf('#3f6fae', GRASS, 'everyone') / 2);
  for (const colour of MANY.slice(0, 50)) assert.ok(see(seenBy(colour, 'in grey')).strength < 1e-3);
});

test('a filter for a whole picture does the same as for one colour', () => {
  for (const eye of ['everyone', 'without red', 'without green', 'in grey'] as const) {
    const rows = filterFor(eye);
    assert.equal(rows?.length, 9);
    for (const colour of MANY.slice(0, 50)) {
      const [r, g, b] = lightOf(colour), sum = (row: number): number => (rows?.[row * 3] ?? 0) * r + (rows?.[row * 3 + 1] ?? 0) * g + (rows?.[row * 3 + 2] ?? 0) * b;
      assert.equal(write([sum(0), sum(1), sum(2)]), seenBy(colour, eye));
    }
  }
  assert.equal(filterFor('without blue'), undefined);
});

test('finds colours that somebody mixes up, and leaves good ones alone', () => {
  assert.deepEqual(confusionsIn({ colours: FOR_EVERYBODY, on: [] }).filter(({ eye }) => eye !== 'without blue'), []);
  const [worst, ...others] = confusionsIn({ colours: ['#b8433a', '#3f6fae', '#6b4e8f'], on: [GRASS] });
  assert.ok(worst && worst.one === 0 && worst.other === 3 && worst.eye === 'without green' && worst.difference < 15, JSON.stringify(worst));
  assert.ok(others.some(({ one, other, eye }) => one === 1 && other === 2 && eye === 'without red'));
  for (const [i, { difference }] of others.entries()) assert.ok(difference >= (others[i - 1] ?? worst).difference, 'the worst comes first');
});

test('sets colours apart with small changes, and changes nothing that is good', () => {
  const colours = ['#b8433a', '#3f6fae', '#d9a441', '#6b4e8f'], on = [GRASS, EARTH], better = setApart({ colours, on });
  assert.equal(better.length, colours.length);
  assert.deepEqual(confusionsIn({ colours: better, on }), []);
  for (const [i, colour] of better.entries()) assert.ok(differenceOf(colour, colours[i] ?? '', 'everyone') < 20, `${colours[i]} became ${colour}`);
  const good = ['#e69f00', '#0072b2'];
  assert.deepEqual(setApart({ colours: good, on: [] }), good);
});

test('sets colours apart by what the screen shows of them', () => {
  /** An evening that takes half of the red and green away. */
  const shown = (colour: string) => { const [r, g, b] = lightOf(colour); return write([r * 0.5, g * 0.5, b * 0.9 + 0.02]); };
  const colours = ['#b8433a', '#3f6fae', '#d9a441', '#6b4e8f'], on = [GRASS, EARTH].map(shown), confused = (some: readonly string[]) => confusionsIn({ colours: some.map(shown), on }).length;
  assert.ok(confused(setApart({ colours, on: [GRASS, EARTH] })) > 0, 'the paints alone do not tell');
  const better = setApart({ colours, on }, shown);
  assert.equal(confused(better), 0, better.join());
  for (const [i, colour] of better.entries()) assert.ok(differenceOf(colour, colours[i] ?? '', 'everyone') < 30, `${colours[i]} became ${colour}`);
});

/** A picture with these colours and shares, in scattered pixels with a little noise. */
function pictureOf(parts: readonly (readonly [string, number])[], pixels: number): Uint8ClampedArray {
  const picture = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    let place = (i * 0.61803398875) % 1;
    const [colour] = parts.find(([, share]) => (place -= share) < 0) ?? parts[0] ?? ['#000000'];
    for (let part = 0; part < 3; part++) picture[i * 4 + part] = parseInt(colour.slice(1 + part * 2, 3 + part * 2), 16) + (i * 31 + part * 17) % 9 - 4;
    picture[i * 4 + 3] = 255;
  }
  return picture;
}

test('finds the main colours of a picture with their shares, and a small one that is striking', () => {
  const parts = [['#6f9a48', 0.62], ['#a9c7d8', 0.25], ['#86704a', 0.1], ['#c02020', 0.03]] as const, picture = pictureOf(parts, 60_000), found = sortPicture(picture, 4);
  assert.equal(found.length, 4);
  for (const [i, [colour, share]] of parts.entries()) {
    const one = found[i];
    assert.ok(one && differenceOf(one.colour, colour, 'everyone') < 4 && near(one.share, share, 0.02), `${colour}: ${JSON.stringify(one)}`);
  }
  assert.deepEqual(sortPicture(picture, 4), found);
  assert.equal(sortPicture(pictureOf([['#336699', 1]], 1000), 6).length, 1, 'one colour is not split into six');
  assert.deepEqual(sortPicture([255, 0, 0, 0], 3), [], 'what cannot be seen does not count');
});

test('reviews a palette by four rules', () => {
  const good = { areas: ['#7f9468', '#8f8266'], paints: ['#a9b3bc', '#14171b', '#efe5cc'], teams: ['#e69f00', '#0072b2'] };
  const failing = (change: Partial<typeof good>) => reviewPalette({ ...good, ...change }).filter(({ passes }) => !passes).map(({ rule }) => rule);
  assert.deepEqual(reviewPalette(good).map(({ rule }) => rule), ['teams apart', 'teams strongest', 'light and dark', 'few hues']);
  assert.deepEqual(failing({}), []);
  assert.deepEqual(failing({ teams: ['#3f6fae', '#6b4e8f'], areas: ['#8c8c84'] }), ['teams apart']);
  assert.deepEqual(failing({ areas: ['#005a00'] }), ['teams strongest']);
  assert.deepEqual(failing({ paints: ['#8a8f94'] }), ['light and dark']);
  assert.deepEqual(failing({ paints: [...good.paints, '#c05050', '#5080c0', '#a050b0'] }), ['few hues']);
  assert.deepEqual(failing({ paints: [...good.paints, '#2a0508', '#04200a', '#151730'] }), [], 'nobody sees a hue in what is nearly black');
});

test('the time to set four teams apart, and to sort a large picture, is within budget', () => {
  const fastest = (work: () => unknown) => Math.min(...Array.from({ length: 6 }, () => { const start = performance.now(); work(); return performance.now() - start; }));
  const picture = pictureOf([['#6f9a48', 0.6], ['#a9c7d8', 0.4]], 1_000_000);
  for (const [name, ms, most] of [
    ['apart', fastest(() => setApart({ colours: ['#b8433a', '#3f6fae', '#d9a441', '#6b4e8f'], on: [GRASS, EARTH] })), budget.setApartMs],
    ['picture', fastest(() => sortPicture(picture, 8)), budget.sortPictureMs],
  ] as const) assert.ok(ms < most, `${name}: ${ms.toFixed(1)} ms, budget is ${most} ms`);
});
