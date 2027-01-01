import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModelFeed } from '@barington/model-feed';

function setUp() {
  const world: { newest: string; broken: boolean; offline: boolean; taken: string[]; wait?: Promise<void> } = { newest: 'a', broken: false, offline: false, taken: [] };
  const feed = createModelFeed({
    newest: async () => { if (world.offline) throw new Error('no answer'); return world.newest; },
    take: async (build) => { await world.wait; if (world.broken) throw new Error('half a file'); world.taken.push(build); },
  });
  return { world, feed };
}

test('takes every build once, in order', async () => {
  const { world, feed } = setUp();
  assert.equal(feed.build, '');
  await feed.check();
  await feed.check();
  world.newest = 'b';
  await feed.check();
  world.newest = 'a';
  await feed.check();
  assert.deepEqual(world.taken, ['a', 'b', 'a']);
  assert.deepEqual([feed.build, feed.problem], ['a', '']);
});

test('keeps what it has when a build is broken, says why, and tries again', async () => {
  const { world, feed } = setUp();
  await feed.check();
  Object.assign(world, { newest: 'b', broken: true });
  await feed.check();
  assert.deepEqual([feed.build, feed.problem], ['a', 'half a file']);
  world.broken = false;
  await feed.check();
  assert.deepEqual([feed.build, feed.problem, world.taken.join()], ['b', '', 'a,b']);
});

test('survives a server that does not answer', async () => {
  const { world, feed } = setUp();
  world.offline = true;
  await feed.check();
  assert.deepEqual([feed.build, feed.problem], ['', 'no answer']);
  world.offline = false;
  await feed.check();
  assert.deepEqual([feed.build, feed.problem], ['a', '']);
});

test('never loads twice at the same time', async () => {
  const { world, feed } = setUp(), gate = Promise.withResolvers<void>();
  world.wait = gate.promise;
  const first = feed.check();
  await feed.check();
  gate.resolve();
  await first;
  assert.deepEqual(world.taken, ['a']);
});
