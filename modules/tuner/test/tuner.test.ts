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
