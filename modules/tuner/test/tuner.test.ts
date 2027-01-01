import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

const folder = `${import.meta.dirname}/..`;

/** A panel with one colour and one slider, room for more, and everything a player can do with it. */
const SETUP = `
  import { createTuner } from '/src/index.ts';
  const kept = new Map(), copied = [], changes = [];
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: (key) => { kept.delete(key); } };
  const parent = document.body.appendChild(document.createElement('div'));
  const open = (...more) => createTuner({ parent, storage, copy: (text) => copied.push(text), groups: [
    { title: 'Ground', controls: [{ kind: 'colour', label: 'Green', value: '#609040', change: (value) => changes.push(['Green', value]) }] },
    { title: 'Brush', controls: [{ kind: 'number', label: 'Strokes', value: 0.25, least: 0, most: 2, change: (value) => changes.push(['Strokes', value]) }] },
    ...more,
  ] });
  const input = (label) => [...parent.querySelectorAll('label')].find((one) => one.textContent.includes(label)).querySelector('input');
  const move = (label, value) => { input(label).value = value; input(label).dispatchEvent(new Event('input', { bubbles: true })); };
  const press = (name) => [...parent.querySelectorAll('button')].find((one) => one.textContent.includes(name)).click();
  const take = () => changes.splice(0);
`;

test('shows the values it starts with, and says nothing until the player does something', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    open();
    report({ values: [input('Green').value, Number(input('Strokes').value)], text: ['Ground', 'Brush', '0.25'].every((one) => parent.textContent.includes(one)), changes: take() });
  ` }), { values: ['#609040', 0.25], text: true, changes: [] });
});

test('tells every change at once, and shows the new number', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    open();
    move('Green', '#112233');
    move('Strokes', '1.5');
    move('Strokes', '1.6');
    report({ changes: take(), shown: parent.textContent.includes('1.6') });
  ` }), { changes: [['Green', '#112233'], ['Strokes', 1.5], ['Strokes', 1.6]], shown: true });
});

test('remembers choices until the next visit, and forgets them on reset', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    const first = open();
    move('Strokes', '1.5');
    take();
    first.dispose();
    const empty = parent.childElementCount === 0;
    const second = open(), applied = take(), values = [input('Green').value, Number(input('Strokes').value)];
    press('Reset');
    const reset = take(), after = Number(input('Strokes').value);
    second.dispose();
    open();
    report({ empty, applied, values, reset, after, later: take() });
  ` }), { empty: true, applied: [['Strokes', 1.5]], values: ['#609040', 1.5], reset: [['Green', '#609040'], ['Strokes', 0.25]], after: 0.25, later: [] });
});

test('ignores a memory that makes no sense', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    open().dispose();
    const results = [];
    const first = open();
    move('Strokes', '1.5');
    move('Green', '#112233');
    first.dispose();
    take();
    const [key, good] = [...kept][0];
    for (const bad of ['', 'nonsense', '[]', 'null', good.replace('1.5', '99'), good.replace('1.5', '-99'), good.replace('1.5', '"many"'), good.replace('#112233', 'red')]) {
      kept.set(key, bad);
      open().dispose();
      results.push(take().map(([label]) => label).join());
    }
    report(results);
  ` }), ['', '', '', '', 'Green', 'Green', 'Green', 'Strokes']);
});

test('copies every choice as text', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    open();
    move('Strokes', '1.5');
    press('Copy');
    report(copied);
  ` }), ['Green: #609040\nStrokes: 1.5']);
});

test('has boxes to tick, which are remembered, copied and reset like the rest', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    const more = { title: 'All', controls: [{ kind: 'switch', label: 'Effects', value: true, change: (value) => changes.push(['Effects', value]) }] };
    const first = open(more), { type, checked } = input('Effects'), quiet = take();
    input('Effects').click();
    const off = take();
    press('Copy');
    first.dispose();
    const second = open(more), applied = take(), still = input('Effects').checked;
    press('Reset');
    const reset = take().at(-1), back = input('Effects').checked;
    input('Effects').click();
    second.dispose();
    take();
    const [key, good] = [...kept][0];
    kept.set(key, good.replace('false', '"no"'));
    open(more);
    report({ type, checked, quiet, off, copied, applied, still, reset, back, nonsense: take() });
  ` }), {
    type: 'checkbox', checked: true, quiet: [], off: [['Effects', false]], copied: ['Green: #609040\nStrokes: 0.25\nEffects: false'],
    applied: [['Effects', false]], still: false, reset: ['Effects', true], back: true, nonsense: [],
  });
});

test('has lists to choose from, and ignores a memory of something that is not in them', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    const more = { title: 'Film', controls: [{ kind: 'choice', label: 'View', value: 'agx', options: ['standard', 'agx', 'filmic'], change: (value) => changes.push(['View', value]) }] };
    const list = () => [...parent.querySelectorAll('label')].find((one) => one.textContent.includes('View')).querySelector('select');
    const choose = (value) => { list().value = value; list().dispatchEvent(new Event('input', { bubbles: true })); };
    const first = open(more), start = list().value, options = [...list().options].map(({ value }) => value);
    choose('filmic');
    const chosen = take();
    press('Copy');
    first.dispose();
    const second = open(more), applied = take(), still = list().value;
    second.dispose();
    const [key, good] = [...kept][0];
    kept.set(key, good.replace('"filmic"', '"nonsense"'));
    open(more);
    report({ start, options, chosen, copied: copied[0].split('\\n').at(-1), applied, still, nonsense: take(), fallback: list().value });
  ` }), {
    start: 'agx', options: ['standard', 'agx', 'filmic'], chosen: [['View', 'filmic']], copied: 'View: filmic', applied: [['View', 'filmic']], still: 'filmic', nonsense: [], fallback: 'agx',
  });
});

test('has curves that bend by their points', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    const more = { title: 'Curves', controls: [{ kind: 'curve', label: 'Curve', value: [[0, 0], [1, 1]], change: (value) => changes.push(value) }] };
    const graph = () => parent.querySelector('svg[aria-label="Curve"]');
    /** Presses, moves and lets go at places from 0 to 1 in the graph, from the bottom left. */
    const point = (type, x, y) => {
      const { left, top, width, height } = graph().getBoundingClientRect();
      graph().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, buttons: 1, clientX: left + x * width, clientY: top + (1 - y) * height }));
    };
    const drag = (...places) => { point('pointerdown', ...places[0]); for (const place of places) point('pointermove', ...place); point('pointerup', ...places.at(-1)); };
    const latest = () => take().at(-1)?.map((pair) => pair.map((value) => Math.round(value * 20) / 20));
    const line = () => graph().querySelector('path').getAttribute('d');
    const first = open(more), straight = line();
    drag([0.5, 0.5], [0.5, 0.8]);
    const added = latest(), bent = line() !== straight;
    drag([0.5, 0.8], [0.25, 0.6]);
    const moved = latest();
    drag([0.25, 0.6], [1.4, 0.6]);
    const stopped = latest();
    drag([stopped[1][0], 0.6], [0.25, 0.6]);
    take();
    // The button was let go outside of the window, so the point stays where it is.
    point('pointerdown', 0.25, 0.6);
    graph().dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, buttons: 0, clientX: 0, clientY: 0 }));
    const loose = take().length;
    press('Copy');
    first.dispose();
    const second = open(more), applied = latest();
    point('dblclick', 0.25, 0.6);
    const removed = latest();
    point('dblclick', 0, 0);
    const two = latest() ?? removed;
    second.dispose();
    const [key] = [...kept][0], nonsense = [];
    for (const bad of ['[[0,0],[2,1]]', '[[0.5,0],[0.1,1]]', '[[0,0]]', '[[0,"a"],[1,1]]', '7']) { kept.set(key, '{"Curve":' + bad + '}'); open(more).dispose(); nonsense.push(take().length); }
    report({ added, bent, moved, loose, ordered: stopped.length === 3 && stopped[1][0] < 1.001 && stopped[1][0] > 0.9, copied: copied[0].split('\\n').at(-1), applied, removed, two, nonsense });
  ` }), {
    added: [[0, 0], [0.5, 0.8], [1, 1]], bent: true, moved: [[0, 0], [0.25, 0.6], [1, 1]], loose: 0, ordered: true, copied: 'Curve: 0,0 0.25,0.6 1,1',
    applied: [[0, 0], [0.25, 0.6], [1, 1]], removed: [[0, 0], [1, 1]], two: [[0, 0], [1, 1]], nonsense: [0, 0, 0, 0, 0],
  });
});

test('groups fold, and a double click on a name brings back its first value', { timeout: 30_000 }, async () => {
  assert.deepEqual(await reportOf({ folder, script: `${SETUP}
    const more = { title: 'Rare', folded: true, controls: [{ kind: 'number', label: 'Size', value: 1, least: 0, most: 2, change: (value) => changes.push(['Size', value]) }] };
    open(more);
    const seen = (label) => input(label).checkVisibility();
    const before = [seen('Strokes'), seen('Size')];
    [...parent.querySelectorAll('summary')].find((one) => one.textContent === 'Rare').click();
    const after = seen('Size');
    move('Strokes', '1.5');
    move('Size', '2');
    take();
    input('Strokes').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const onSlider = take();
    [...parent.querySelectorAll('label')].find((one) => one.textContent.includes('Strokes')).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    report({ before, after, onSlider, reset: take(), others: Number(input('Size').value), remembered: [...kept.values()][0].includes('1.5') });
  ` }), { before: [true, false], after: true, onSlider: [], reset: [['Strokes', 0.25]], others: 2, remembered: false });
});
