import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';
import type { Style } from '@barington/style';

const folder = `${import.meta.dirname}/..`;
const STYLE: Style = {
  palette: { sky: '#a9c7d8', ground: '#6f9a48', teams: ['#b8433a', '#3f6fae', '#6b4e8f'] },
  paintBox: { paints: { steel: '#a9b3bc', brass: '#d6a13a', leather: '#5d3d28', linen: '#efe5cc', ink: '#14171b' }, leaning: { dark: '#5a4fc0', light: '#fff1d6', strength: 0.3 } },
  light: { sun: '#fff1d6', sunStrength: 3.1, above: '#a9c7d8', below: '#8fa6c4', ambientStrength: 1.7 },
  painting: { earth: '#86704a', strokes: 0.16, strokeLength: 6, bare: 0.05, spotSize: 7, softness: 0.3 },
  filter: {
    colours: { exposure: 0, temperature: 6500, tint: 0, shadows: '#5a4fc0', lights: '#e6e0ff', strength: 0.5, vividness: 1.05, look: 'none', view: 'standard', gamma: 1, curves: { all: [], red: [], green: [], blue: [] } },
    glow: { strength: 0, size: 0.6, threshold: 0.9 }, occlusion: { strength: 0, radius: 0.8 }, focus: { blur: 0, depth: 0.25, seconds: 0, swing: 0, sparkle: 0 }, lens: { sharpness: 0, fringe: 0, vignette: 0, grain: 0 },
  },
};

/** A panel, and everything a player can do with it. What a player sees and presses is found by its name. */
const SETUP = `
  import { createMixer } from '/src/index.ts';
  const style = ${JSON.stringify(STYLE)};
  const matte = { team: false, shine: 0, grain: 'plain', grainSize: 1, grainDepth: 0 };
  const materials = { steel: { ...matte, colour: { of: 'steel', lighter: 0 } }, mail: { ...matte, colour: { of: 'steel', lighter: -0.42 } }, team: { ...matte, colour: '#ffffff', team: true } };
  const kept = new Map(), copied = [], changes = [];
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: (key) => { kept.delete(key); } };
  const view = document.body.appendChild(document.createElement('main')), parent = view.appendChild(document.createElement('aside'));
  const open = () => createMixer({ parent, view, storage, copy: (text) => copied.push(text), style, sunOnGround: 0.72, materials, change: (mix) => changes.push(mix) });
  const named = (name) => [...parent.querySelectorAll('button, input, select')].find((one) => (one.getAttribute('aria-label') ?? one.textContent).trim() === name) ?? (() => { throw new Error('nothing is called ' + name); })();
  const press = (name) => named(name).click();
  const fill = (name, value) => { const one = named(name); one.value = value; one.dispatchEvent(new Event(one.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  const last = () => changes.at(-1);
  const text = () => parent.textContent;
`;
const see = (script: string) => reportOf({ folder, script: SETUP + script });

test('starts with the style as it is, and says nothing until the player does something', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const mixer = open();
    report({ changes, same: JSON.stringify(mixer.mix) === JSON.stringify({ palette: style.palette, paintBox: style.paintBox }), names: ['steel', 'brass', 'leather', 'linen', 'ink', 'ground', 'team 1', 'team 2', 'team 3'].every((name) => named(name)), uses: text().includes('mail') });
  `), { changes: [], same: true, names: true, uses: true });
});

test('changes the colour that was picked, and nothing else', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const mixer = open();
    press('brass');
    fill('Written as', '#c08030');
    const brass = last();
    press('team 2');
    fill('Written as', '#2060c0');
    const team = last();
    fill('Written as', '#zz');
    press('steel');
    const steel = named('Written as').value;
    report({ brass: brass.paintBox.paints, before: brass.palette.teams, teams: team.palette.teams, ignored: last() === team, steel, mix: mixer.mix === team });
  `), { brass: { ...STYLE.paintBox.paints, brass: '#c08030' }, before: STYLE.palette.teams, teams: ['#b8433a', '#2060c0', '#6b4e8f'], ignored: true, steel: '#a9b3bc', mix: true });
});

test('lightness, strength and hue each change on their own', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    import { see } from '@barington/colour';
    open();
    press('ground');
    const now = () => see(last()?.palette.ground ?? style.palette.ground), start = now(), near = (one, other, margin) => Math.abs(one - other) < margin;
    fill('Lightness', '0.5');
    const darker = now();
    fill('Hue', '100');
    const turned = now();
    fill('Strength', '0.05');
    const weaker = now();
    report({
      darker: near(darker.lightness, 0.5, 0.01) && near(darker.hue, start.hue, 2) && near(darker.strength, start.strength, 0.01),
      turned: near(turned.hue, 100, 2) && near(turned.lightness, 0.5, 0.01),
      weaker: near(weaker.strength, 0.05, 0.005) && near(weaker.hue, 100, 4) && near(weaker.lightness, 0.5, 0.01),
    });
  `), { darker: true, turned: true, weaker: true });
});

test('a hue survives being made grey and strong again', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    import { see } from '@barington/colour';
    open();
    press('ground');
    const hue = see(style.palette.ground).hue;
    fill('Strength', '0');
    fill('Strength', '0.1');
    report(Math.abs(see(last().palette.ground).hue - hue) < 3);
  `), true);
});

test('finds the paint for what the screen should show', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    import { appearanceOf } from '@barington/appearance';
    import { differenceOf } from '@barington/colour';
    open();
    press('ground');
    press('On the screen');
    fill('Written as', '#70a050');
    const { ground } = last().palette, shown = appearanceOf(ground, { light: style.light, sun: 0.72, colours: style.filter.colours });
    const close = differenceOf(shown, '#70a050', 'everyone') < 2, field = named('Written as').value, honest = !text().includes('No paint');
    fill('Written as', '#00ff00');
    report({ close, other: ground !== '#70a050', field, honest, impossible: text().includes('No paint') });
  `), { close: true, other: true, field: '#70a050', honest: true, impossible: true });
});

test('reviews the palette as the screen shows it, and sets the teams apart there', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    import { appearanceOf } from '@barington/appearance';
    import { confusionsIn } from '@barington/colour';
    open();
    const shown = (sun) => (colour) => appearanceOf(colour, { light: style.light, sun, colours: style.filter.colours });
    const confused = (teams) => confusionsIn({ colours: teams.map(shown(1)), on: [style.palette.ground, style.painting.earth].map(shown(0.72)) });
    const before = confused(style.palette.teams).length, told = ['team 1', 'ground', 'without green'].every((part) => text().includes(part));
    press('Set the teams apart');
    report({ before: before > 0, told, after: confused(last().palette.teams), others: JSON.stringify(last().paintBox) === JSON.stringify(style.paintBox) });
  `), { before: true, told: true, after: [], others: true });
});

test('shows everything through other eyes, and back', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const mixer = open(), none = view.style.filter;
    fill('Seen by', 'without green');
    const filtered = view.style.filter.includes('url(');
    fill('Seen by', 'everyone');
    const back = view.style.filter;
    fill('Seen by', 'in grey');
    mixer.dispose();
    report({ none, filtered, back, after: view.style.filter, empty: parent.childElementCount === 0, changes });
  `), { none: '', filtered: true, back: '', after: '', empty: true, changes: [] });
});

test('takes colours from a picture', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    import { differenceOf } from '@barington/colour';
    open();
    press('leather');
    const picture = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }), pen = picture.getContext('2d');
    for (const [colour, x] of [['#336699', 0], ['#cc8844', 45]]) { pen.fillStyle = colour; pen.fillRect(x, 0, 60 - x, 40); }
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((done) => picture.toBlob(done))], 'game.png', { type: 'image/png' }));
    const input = named('Picture');
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const found = () => [...parent.querySelectorAll('button')].filter((one) => one.getAttribute('aria-label')?.startsWith('from the picture'));
    while (!found().length) await new Promise((done) => setTimeout(done, 20));
    const count = found().length;
    found()[1].click();
    report({ count, close: differenceOf(last().paintBox.paints.leather, '#cc8844', 'everyone') < 4 });
  `), { count: 2, close: true });
});

test('remembers the mix until the next visit, takes it along, and forgets it on reset', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const first = open();
    press('steel');
    fill('Written as', '#8899aa');
    first.dispose();
    changes.length = 0;
    const second = open(), applied = changes.map((mix) => mix.paintBox.paints.steel);
    press('Copy');
    const facts = new Function('return {' + copied[0] + '}')(), same = JSON.stringify(facts) === JSON.stringify(second.mix);
    press('Reset');
    const reset = last().paintBox.paints.steel;
    second.dispose();
    changes.length = 0;
    open();
    const quiet = changes.length;
    const results = [];
    for (const bad of ['', 'nonsense', '[]', 'null', '{"palette":{}}', JSON.stringify(first.mix).replace('#8899aa', 'red'), JSON.stringify(first.mix).replace('"strength":0.3', '"strength":7')]) {
      parent.replaceChildren();
      kept.clear();
      const key = (open(), press('steel'), fill('Written as', '#101010'), [...kept.keys()][0]);
      kept.set(key, bad);
      parent.replaceChildren();
      changes.length = 0;
      results.push(open().mix.paintBox.paints.steel, changes.length);
    }
    report({ applied, same, reset, quiet, results: [...new Set(results)] });
  `), { applied: ['#8899aa'], same: true, reset: '#a9b3bc', quiet: 0, results: ['#a9b3bc', 0] });
});
