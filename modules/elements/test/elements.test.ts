import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

const see = (script: string) => reportOf({ folder: `${import.meta.dirname}/..`, script: `import { addElement, sayFor } from '/src/index.ts';\n${script}` });

test('adds an element at the end, with its style and text', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const first = addElement(document.body, 'p', '', 'first'), second = addElement(document.body, 'button', 'width:50px', '<b>second</b>'), empty = addElement(second, 'i', '');
    report({ last: document.body.lastElementChild === second, after: first.nextElementSibling === second, text: second.textContent, wide: second.offsetWidth, empty: empty.textContent, inside: empty.parentElement === second });
  `), { last: true, after: true, text: '<b>second</b>', wide: 50, empty: '', inside: true });
});

test('a button says something for a moment, also when it is pressed twice', { timeout: 30_000 }, async () => {
  assert.deepEqual(await see(`
    const button = addElement(document.body, 'button', '', 'Copy');
    sayFor(button, 'Copied');
    const now = button.textContent;
    setTimeout(() => sayFor(button, 'Copied'), 300);
    setTimeout(() => report({ now, later: button.textContent }), 2000);
  `), { now: 'Copied', later: 'Copy' });
});
