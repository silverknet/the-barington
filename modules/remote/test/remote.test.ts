import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

const see = (script: string) => reportOf({ folder: `${import.meta.dirname}/..`, script: `
  import { createRemote } from '/src/index.ts';
  const asked = [], note = (what) => (...given) => { asked.push([what, ...given]); };
  const remote = createRemote({ parent: document.body, movements: ['ready', 'swing'], play: note('play'), look: note('look'), before: note('before') });
  const state = { movement: 'ready', moment: 0.25, pace: 1, before: false, changed: false };
  const button = (name) => [...document.querySelectorAll('button')].find(({ textContent }) => textContent === name);
  const slide = (value) => { const input = document.querySelector('input[type=range]'); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  const key = (name, target = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  remote.show(state);
  ${script}` });

test('a button for every movement, and the one that plays is marked', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    button('swing').click();
    const marked = () => [...document.querySelectorAll('[aria-pressed=true]')].map(({ textContent }) => textContent);
    const first = marked();
    remote.show({ ...state, movement: 'swing' });
    report({ asked, first, then: marked() });
  `), { asked: [['play', { movement: 'swing' }]], first: ['ready'], then: ['swing'] });
});

test('stops and goes on, and the slider stops at a moment', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    button('Stop').click();
    remote.show({ ...state, pace: 0 });
    button('Play').click();
    key(' ');
    slide(0.5);
    report({ asked, at: Number(document.querySelector('input[type=range]').value) });
  `), { asked: [['play', { pace: 0 }], ['play', { pace: 1 }], ['play', { pace: 1 }], ['play', { moment: 0.5, pace: 0 }]], at: 0.5 });
});

test('goes on as slowly as it was before it stopped', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    remote.show({ ...state, pace: 0.25 });
    remote.show({ ...state, pace: 0 });
    button('Play').click();
    report(asked);
  `), [['play', { pace: 0.25 }]]);
});

test('looks from the sides that matter, and as far away as in the game', { timeout: 30_000 }, async () => {
  const asked = await see(`for (const name of ['Front', 'Side', 'Back', 'Head', 'In battle']) button(name).click(); report(asked);`);
  assert.ok(Array.isArray(asked) && asked.length === 5 && asked.every(([what]) => what === 'look'));
  const [front, side, back, head, far] = asked.map(([, view]) => view);
  assert.deepEqual([front.turn, side.turn, back.turn], [0, 90, 180]);
  assert.ok(head.metres < front.metres && head.aim > front.aim && far.metres > front.metres * 3);
});

test('compares with before, once there is something to compare', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const off = button('Before').disabled;
    key('b');
    remote.show({ ...state, changed: true });
    button('Before').click();
    remote.show({ ...state, changed: true, before: true });
    key('b');
    report({ off, asked });
  `), { off: true, asked: [['before', true], ['before', false]] });
});

test('leaves the keys alone while somebody types, and everything after it is disposed of', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const field = document.body.appendChild(document.createElement('textarea'));
    key(' ', field);
    remote.dispose();
    key(' ');
    report({ asked, left: document.querySelectorAll('button, input').length });
  `), { asked: [], left: 0 });
});
