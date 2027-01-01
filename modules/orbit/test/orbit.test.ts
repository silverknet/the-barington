import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { reportOf } from '@barington/browser-test';
import { createOrbit } from '@barington/orbit';

const rounded = (numbers: readonly number[]) => numbers.map((number) => Number(number.toFixed(6)) + 0);
const setUp = () => { const camera = new PerspectiveCamera(); return { camera, orbit: createOrbit({ camera }) }; };

test('looks from every side at what stands in the middle', () => {
  const { camera, orbit } = setUp(), ahead = new Vector3();
  orbit.look({ turn: 0, height: 0, metres: 5, aim: 1 });
  assert.deepEqual(rounded(camera.position.toArray()), rounded([0, 1, 5]));
  assert.deepEqual(rounded(camera.getWorldDirection(ahead).toArray()), rounded([0, 0, -1]));
  orbit.look({ turn: 90 });
  assert.deepEqual(rounded(camera.position.toArray()), rounded([5, 1, 0]));
  orbit.look({ turn: 180, height: 30, metres: 4 });
  assert.deepEqual(rounded(camera.position.toArray()), rounded([0, 3, -4 * Math.cos(Math.PI / 6)]));
  assert.deepEqual(rounded(camera.getWorldDirection(ahead).toArray()), rounded([0, -0.5, Math.cos(Math.PI / 6)]));
});

test('remembers from where it looks, and changes only what it is told to', () => {
  const { orbit } = setUp();
  orbit.look({ turn: 30, height: 10, metres: 6, aim: 1.2 });
  orbit.look({ metres: 8 });
  assert.deepEqual(orbit.view, { turn: 30, height: 10, metres: 8, aim: 1.2 });
});

test('never goes below the ground, into the model or over its head', () => {
  const { camera, orbit } = setUp();
  orbit.look({ height: -80, metres: 10, aim: 0 });
  assert.ok(camera.position.y > 0, `${camera.position.y} metres high`);
  orbit.look({ height: 400, metres: 0, aim: 1 });
  const { height, metres } = orbit.view;
  assert.ok(height < 90 && metres >= 1, `${height} degrees, ${metres} metres`);
  orbit.look({ metres: NaN });
  assert.equal(orbit.view.metres, metres);
});

test('follows the hand until it is disposed of', { timeout: 30_000 }, async () => {
  const report = await reportOf({ folder: `${import.meta.dirname}/..`, script: `
    import { PerspectiveCamera } from 'three';
    import { createOrbit } from '/src/index.ts';
    const orbit = createOrbit({ camera: new PerspectiveCamera(), surface: canvas }), views = [];
    const say = () => views.push(orbit.view);
    const drag = (x, y, more = {}) => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 50, clientY: 50, bubbles: true, ...more }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 50 + x, clientY: 50 + y, bubbles: true, ...more }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 50 + x, clientY: 50 + y, bubbles: true, ...more }));
    };
    orbit.look({ turn: 0, height: 20, metres: 6, aim: 1 }); say();
    drag(40, 0); say();
    drag(0, 40); say();
    drag(0, 40, { shiftKey: true }); say();
    const wheel = new WheelEvent('wheel', { deltaY: 200, cancelable: true }); canvas.dispatchEvent(wheel); say();
    canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 99, clientY: 99 })); say();
    orbit.dispose(); drag(40, 40); say();
    report({ views, held: wheel.defaultPrevented });
  ` });
  assert.ok(typeof report === 'object' && report && 'views' in report && 'held' in report && Array.isArray(report.views));
  const [start, sideways, up, raised, further, hovered, after] = report.views;
  // Whoever drags to the right turns the model to the right, so the camera goes left around it.
  assert.ok(sideways.turn < start.turn && sideways.height === start.height);
  assert.ok(up.height > sideways.height && up.turn === sideways.turn);
  assert.ok(raised.aim > up.aim && raised.height === up.height);
  assert.ok(further.metres > raised.metres);
  assert.deepEqual([hovered, after], [further, further]);
  assert.equal(report.held, true, 'the page would scroll too');
});
