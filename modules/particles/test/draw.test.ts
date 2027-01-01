import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportOf } from '@barington/browser-test';

/**
 * Draws bursts on a green background, 12 metres wide and 20 pixels per metre, from straight above or from the side.
 * Blood is red, sparks are blue. Each view tells which colour is at some places, and "dark" where nothing shines.
 */
const PAGE = (forceWebGL: boolean) => `
  import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
  import { createParticles } from '/src/index.ts';
  const renderer = new WebGPURenderer({ canvas, forceWebGL: ${forceWebGL} });
  await renderer.init();
  renderer.setSize(240, 240, false);
  const copy = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }).getContext('2d');
  const lamp = new AmbientLight('white', 3), sun = new DirectionalLight('white', 3);
  sun.position.set(0, 1, 0);

  const cameraAt = (y, z) => {
    const camera = new PerspectiveCamera(Math.atan(6 / 60) * 360 / Math.PI, 1, 1, 100);
    camera.position.set(0, y, z);
    if (y > 0) camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return camera;
  };
  /** From above, places are x and z. From the side, they are x and height. */
  const above = cameraAt(60, 0), aside = cameraAt(0, 60);
  const pixels = (object, camera, places, lights) => {
    const scene = new Scene();
    scene.background = new Color(lights.includes(lamp) ? '#00ff00' : '#000000');
    scene.add(object, ...lights);
    renderer.render(scene, camera);
    copy.drawImage(canvas, 0, 0);
    return places.map(([x, down]) => [...copy.getImageData(120 + x * 20, 120 + (camera === above ? down : -down) * 20, 1, 1).data.slice(0, 3)]);
  };
  const look = (object, camera, places, lights = [lamp]) => pixels(object, camera, places, lights).map((pixel) => {
    const most = Math.max(...pixel);
    return most < 30 ? 'dark' : ['red', 'green', 'blue'][pixel.indexOf(most)];
  }).join(' ');

  const basic = { colour: '#ff0000', glow: 0, size: 0.5, speed: 4, spread: 0, seconds: 5, stain: 0.8, grows: 0.1 };
  const effects = { blood: basic, pool: { ...basic, speed: 0.01, stain: 3, grows: 4 }, sparks: { ...basic, colour: '#000080', glow: 1, seconds: 0.4, stain: 0 } };
  const start = (effect, { spread = 0, capacity = 1000, count = 200, x = -3, y = 2, towardsX = 1, towardsZ = 0 } = {}) => {
    const particles = createParticles({ effects: { ...effects, blood: { ...effects.blood, spread } }, capacity });
    // Nothing bursts at the very beginning of a game.
    particles.step(3);
    particles.step(4);
    particles.burst({ effect, x, y, z: 0, towardsX, towardsZ, count });
    particles.step(0);
    return particles;
  };
  const seen = {};

  const blood = start('blood');
  seen.starts = look(blood.object, aside, [[-3, 2], [-2, 1.5]]);
  blood.step(0.3);
  // Blood that flies falls 4.9 metres times the seconds squared.
  seen.flies = look(blood.object, aside, [[-3, 2], [-2.1, 1.56], [-2.1, 2.3], [-2.1, 0.8]]);
  blood.step(0.7);
  // The slowest come down after one metre, the quickest after two and a half.
  const landed = [[-1.9, 0], [-1.3, 0], [-0.55, 0], [-3, 0], [0.5, 0], [-1.3, 2]];
  seen.lands = look(blood.object, above, landed);
  seen.liesFlat = look(blood.object, aside, [[-1.3, 0.3]]);
  blood.step(60);
  seen.stays = look(blood.object, above, landed);
  seen.litFromAbove = look(blood.object, above, [[-1.3, 0]], [sun]);

  const away = start('blood', { x: 0, towardsX: 0, towardsZ: -1 });
  away.step(1);
  seen.fliesAway = look(away.object, above, [[0, -1.7], [0, 1.7], [1.7, 0], [-1.7, 0]]);

  const everywhere = start('blood', { spread: 1, x: 0, count: 1000 });
  everywhere.step(1.5);
  seen.spreads = look(everywhere.object, above, [[1, 0], [-1, 0], [0, 1], [0, -1]]);

  const pool = start('pool', { x: 0, y: 0.1 });
  pool.step(0.5);
  seen.poolBegins = look(pool.object, above, [[0, 0], [0.9, 0]]);
  pool.step(8);
  seen.poolGrows = look(pool.object, above, [[0, 0], [0.9, 0], [2.5, 0]]);

  const sparks = start('sparks');
  sparks.step(0.1);
  seen.sparksFly = look(sparks.object, aside, [[-2.7, 1.95]]);
  // They look the same by day and by night.
  const [[day], [night]] = [[lamp], []].map((lights) => pixels(sparks.object, aside, [[-2.7, 1.95]], lights));
  seen.sparksGlow = night[2] > 100 && Math.abs(day[2] - night[2]) < 3;
  sparks.step(0.9);
  seen.sparksEnd = look(sparks.object, above, landed);
  const unlit = start('blood');
  unlit.step(0.1);
  seen.bloodDoesNotGlow = look(unlit.object, aside, [[-2.7, 1.95]], []);

  // With room for 100, the oldest has faded when 98 newer ones came, but not yet after 50.
  const old = start('sparks', { x: 5, y: 0.1, count: 60, capacity: 100 });
  old.burst({ effect: 'pool', x: 0, y: 0.1, z: 0, towardsX: 1, towardsZ: 0, count: 1 });
  old.step(20);
  const more = (count) => { old.burst({ effect: 'sparks', x: 5, y: 1, z: 5, towardsX: 1, towardsZ: 0, count }); old.step(1); };
  more(50);
  seen.halfFull = look(old.object, above, [[0, 0]]);
  more(48);
  seen.nearlyFull = look(old.object, above, [[0, 0]]);
  report(seen);
`;

for (const [name, forceWebGL] of [['webgpu', false], ['the webgl fallback', true]] as const) {
  test(`flies, falls, stains and glows on the graphics card with ${name}`, { timeout: 30_000 }, async () => {
    assert.deepEqual(await reportOf({ folder: `${import.meta.dirname}/..`, script: PAGE(forceWebGL) }), {
      starts: 'red green',
      flies: 'green red green green',
      lands: 'red red red green green green',
      liesFlat: 'green',
      stays: 'red red red green green green',
      litFromAbove: 'red',
      fliesAway: 'red green green green',
      spreads: 'red red red red',
      poolBegins: 'red green',
      poolGrows: 'red red green',
      sparksFly: 'blue',
      sparksGlow: true,
      sparksEnd: 'green green green green green green',
      bloodDoesNotGlow: 'dark',
      halfFull: 'red',
      nearlyFull: 'green',
    });
  });
}
