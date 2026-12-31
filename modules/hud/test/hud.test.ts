import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHud } from '@barington/hud';

const frame = { frameMs: 10, workMs: 2, units: 2000, drawCalls: 3, triangles: 123456 };

test('writes twice per second, not every frame', () => {
  const texts: string[] = [];
  const hud = createHud({ write: (text) => { texts.push(text); } });
  for (let i = 0; i < 49; i++) hud.record(frame);
  assert.equal(texts.length, 0);
  for (let i = 0; i < 51; i++) hud.record(frame);
  assert.equal(texts.length, 2);
});

test('shows every number that matters', () => {
  const texts: string[] = [];
  const hud = createHud({ write: (text) => { texts.push(text); } });
  for (let i = 0; i < 50; i++) hud.record(frame);
  const text = texts.join();
  for (const part of ['100 fps', '10.0 ms', '2.0 ms', '2,000 units', '3 draw calls', '123,456 triangles']) assert.ok(text.includes(part), `${part} is missing in: ${text}`);
});

test('shows the slowest frame, which an average would hide', () => {
  const texts: string[] = [];
  const hud = createHud({ write: (text) => { texts.push(text); } });
  for (let i = 0; i < 40; i++) hud.record(frame);
  hud.record({ ...frame, frameMs: 100 });
  assert.match(texts.join(), /slowest 100\.0 ms/);
});

test('remembers a slow frame that came before fast ones', () => {
  const texts: string[] = [];
  const hud = createHud({ write: (text) => { texts.push(text); } });
  hud.record({ ...frame, frameMs: 100 });
  for (let i = 0; i < 40; i++) hud.record(frame);
  assert.match(texts.join(), /slowest 100\.0 ms/);
});
