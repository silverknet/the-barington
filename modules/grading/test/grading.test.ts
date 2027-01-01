import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bakeTable, curveAt, grade, listLooks, listViews, type Rgb, type Table } from '@barington/grading';
import type { Colours } from '@barington/style';
import budget from '../budget.json' with { type: 'json' };

const PLAIN: Colours = {
  exposure: 0, temperature: 6500, tint: 0, shadows: '#808080', lights: '#808080', strength: 0, vividness: 1, look: 'none', view: 'standard', gamma: 1,
  curves: { all: [], red: [], green: [], blue: [] },
};
/** Everything at once, like a real style. */
const BUSY: Colours = {
  exposure: 0.3, temperature: 7200, tint: 8, shadows: '#4030c0', lights: '#ffe0c0', strength: 0.5, vividness: 1.1, look: 'medium high contrast', view: 'agx', gamma: 1.05,
  curves: { all: [[0, 0], [0.25, 0.2], [0.75, 0.8], [1, 1]], red: [], green: [], blue: [[0, 0.05], [1, 1]] },
};
const grey = (value: number): Rgb => [value, value, value];
const GRASS: Rgb = [0.16, 0.33, 0.06];
/** From what the screen shows back to light. */
const lightOf = (shown: number) => shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4;
const brightnessOf = ([r, g, b]: Rgb) => 0.2126 * lightOf(r) + 0.7152 * lightOf(g) + 0.0722 * lightOf(b);
const near = (one: Rgb, other: Rgb, margin: number) => one.every((value, i) => Math.abs(value - (other[i] ?? NaN)) <= margin);

test('a stop of exposure doubles the light', () => {
  for (const view of listViews()) for (const [exposure, times] of [[1, 2], [2, 4], [-1, 0.5]] as const)
    assert.ok(near(grade({ ...PLAIN, view, exposure }, [0.1, 0.2, 0.05]), grade({ ...PLAIN, view }, [0.1 * times, 0.2 * times, 0.05 * times]), 1e-6), `${view}, ${exposure}`);
});

test('temperature makes warmer or cooler, and tint greener or more magenta, equally bright', () => {
  const [warmR, , warmB] = grade({ ...PLAIN, temperature: 9000 }, grey(0.3)), [coldR, , coldB] = grade({ ...PLAIN, temperature: 4500 }, grey(0.3));
  const [same] = grade(PLAIN, grey(0.3));
  assert.ok(warmR > same + 0.02 && warmB < same - 0.02, `warm is ${warmR} and ${warmB}, was ${same}`);
  assert.ok(coldR < same - 0.02 && coldB > same + 0.02, `cold is ${coldR} and ${coldB}, was ${same}`);
  const [pinkR, pinkG, pinkB] = grade({ ...PLAIN, tint: 60 }, grey(0.3)), [, greenG] = grade({ ...PLAIN, tint: -60 }, grey(0.3));
  assert.ok(pinkG < same - 0.01 && pinkR > pinkG && pinkB > pinkG && greenG > same + 0.01);
  for (const change of [{ temperature: 3000 }, { temperature: 12000 }, { tint: 100 }, { tint: -100 }])
    assert.ok(Math.abs(brightnessOf(grade({ ...PLAIN, ...change }, grey(0.3))) / 0.3 - 1) < 0.01, JSON.stringify(change));
});

test('tints reach dark and light apart, also colours that have nothing of them, without changing brightness', () => {
  const tinted = { ...PLAIN, shadows: '#4030c0', lights: '#ffd080', strength: 1 };
  const [dr, dg, db] = grade(tinted, grey(0.0144)), [lr, , lb] = grade(tinted, grey(0.87));
  assert.ok(db > dr + 0.02 && dr > dg && lr > lb + 0.04);
  const grass = grade({ ...tinted, lights: '#c0b0ff' }, [0.117, 0.352, 0]);
  assert.ok(grass[2] > 0.24, `blue is ${grass[2]}`);
  assert.ok(Math.abs(brightnessOf(grass) / (0.2126 * 0.117 + 0.7152 * 0.352) - 1) < 0.02);
  const cape = grade(tinted, [0.3, 0.02, 0.02]);
  assert.ok(Math.abs(brightnessOf(cape) / (0.2126 * 0.3 + 0.7874 * 0.02) - 1) < 0.02, `a red cape has brightness ${brightnessOf(cape)}`);
});

test('without strength, or with greys, tints change nothing', () => {
  for (const light of [grey(0.0144), grey(0.2), grey(0.87), GRASS]) {
    assert.ok(near(grade({ ...PLAIN, shadows: '#4030c0', lights: '#ffd080' }, light), grade(PLAIN, light), 1e-6));
    assert.ok(near(grade({ ...PLAIN, shadows: '#909090', lights: '#505050', strength: 1 }, light), grade(PLAIN, light), 1e-6));
  }
});

test('vividness goes from black and white to more than it was', () => {
  const [r, g, b] = grade({ ...PLAIN, vividness: 0 }, GRASS), [, vividG, vividB] = grade({ ...PLAIN, vividness: 1.3 }, GRASS), [, plainG, plainB] = grade(PLAIN, GRASS);
  assert.ok(Math.abs(r - g) < 1e-6 && Math.abs(g - b) < 1e-6);
  assert.ok(vividG - vividB > plainG - plainB + 0.03);
});

test('however vivid, a colour keeps a little of everything and its brightness', () => {
  const cape = grade({ ...PLAIN, vividness: 2 }, [0.3, 0.02, 0.02]);
  assert.ok(Math.min(...cape) > 0.005, `some of it is gone: ${cape.join(' ')}`);
  assert.ok(Math.abs(brightnessOf(cape) / (0.2126 * 0.3 + 0.7874 * 0.02) - 1) < 0.02, `brightness is ${brightnessOf(cape)}`);
});

test('gamma brightens the middle, and leaves black and white', () => {
  for (const value of [0, 0.05, 0.3, 1]) assert.ok(near(grade({ ...PLAIN, gamma: 2 }, grey(value)), grey(grade(PLAIN, grey(value))[0] ** 0.5), 1e-6));
});

test('curves go through their points and never past them', () => {
  const points = [[0.1, 0], [0.3, 0.6], [0.5, 0.6], [0.9, 1]] as const;
  for (const [x, y] of points) assert.ok(Math.abs(curveAt(points, x) - y) < 1e-9);
  assert.deepEqual([curveAt(points, 0), curveAt(points, 1), curveAt([], 0.37), curveAt([[0.5, 0.2]], 0.9)], [0, 1, 0.37, 0.2]);
  let before = 0;
  for (let x = 0; x <= 1; x += 0.01) {
    const now = curveAt(points, x);
    assert.ok(now >= before - 1e-9 && (x < 0.3 || x > 0.5 || Math.abs(now - 0.6) < 1e-9), `${now} at ${x}`);
    before = now;
  }
  // Smooth: a curve bends, where straight lines would have a corner.
  const slope = (x: number) => (curveAt([[0, 0], [0.5, 0.3], [1, 1]], x + 1e-4) - curveAt([[0, 0], [0.5, 0.3], [1, 1]], x)) / 1e-4;
  assert.ok(Math.abs(slope(0.4999) - slope(0.5001)) < 0.02);
});

test('curves change what the screen shows, all colours first and then each its own', () => {
  const [value] = grade(PLAIN, grey(0.2)), curves = { ...PLAIN.curves, all: [[0, 0.1], [1, 0.9]], red: [[0, 0], [1, 0.5]] } as const;
  const wanted = 0.1 + 0.8 * value;
  assert.ok(near(grade({ ...PLAIN, curves }, grey(0.2)), [wanted / 2, wanted, wanted], 1e-6));
});

test('more light never looks darker, and everything stays between black and white', () => {
  for (const view of listViews()) for (const look of listLooks()) {
    let before = 0;
    for (let stop = -12; stop <= 8; stop += 0.1) {
      const [value] = grade({ ...PLAIN, view, look }, grey(0.18 * 2 ** stop));
      assert.ok(value >= before - 1e-6 && value <= 1, `${view} with ${look} went from ${before} to ${value}`);
      before = value;
    }
  }
  for (const light of [[40, 0, 0], [0, 0, 9], [0, 0, 0], [0, 30, 0.1]] as const) for (const view of listViews())
    assert.ok(grade({ ...BUSY, view }, light).every((value) => value >= 0 && value <= 1));
});

/** Reads a colour from the table the way a graphics card does, by mixing the eight nearest. */
function lookUp({ size, soft, stops, values }: Table, light: Rgb): Rgb {
  const at = light.map((value) => Math.min(size - 1, Math.log2(value / soft + 1) / stops * (size - 1)));
  const mixed = [0, 1, 2].map((part) => {
    let sum = 0;
    for (let corner = 0; corner < 8; corner++) {
      let share = 1, index = 0;
      at.forEach((place, axis) => {
        const low = Math.min(size - 2, Math.floor(place)), up = corner >> axis & 1;
        share *= up ? place - low : 1 - place + low;
        index += (low + up) * size ** axis;
      });
      sum += share * (values[index * 4 + part] ?? NaN);
    }
    return sum;
  });
  return [mixed[0] ?? NaN, mixed[1] ?? NaN, mixed[2] ?? NaN];
}

test('the table gives the same colours as working them out', () => {
  for (const colours of [PLAIN, { ...PLAIN, view: 'agx' as const }, { ...PLAIN, view: 'neutral' as const }, BUSY]) {
    const table = bakeTable(colours, 33);
    assert.equal(table.values.length, 33 ** 3 * 4);
    assert.ok(near(lookUp(table, [0, 0, 0]), grade(colours, [0, 0, 0]), 1e-3), 'black');
    const wrong: number[] = [];
    for (let i = 0; i < 400; i++) {
      // Colours of every brightness that fits on the screen, strong and weak ones.
      const light = [0, 1, 2].map((part) => 0.18 * 2 ** (-6 + 8.4 * ((i * (0.618 + part * 0.137)) % 1))), [r = NaN, g = NaN, b = NaN] = light;
      const shown = lookUp(table, [r, g, b]).map((value) => Math.min(1, value)), goal = grade(colours, [r, g, b]);
      wrong.push(...shown.map((value, part) => Math.abs(value - (goal[part] ?? NaN))));
    }
    wrong.sort((a, b) => a - b);
    const usual = wrong[Math.floor(wrong.length * 0.5)] ?? NaN, worst = wrong[Math.floor(wrong.length * 0.99)] ?? NaN;
    assert.ok(usual < 0.003 && worst < 0.02, `${colours.view}: usually ${usual.toFixed(4)}, at worst ${worst.toFixed(4)}`);
  }
});

test('the time to bake a table, which happens while a slider moves, is within budget', () => {
  const times = Array.from({ length: 8 }, () => { const start = performance.now(); bakeTable(BUSY, 33); return performance.now() - start; });
  assert.ok(Math.min(...times) < budget.bakeMs, `${Math.min(...times).toFixed(1)} ms, budget is ${budget.bakeMs} ms`);
});
