import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appearanceOf, paintFor, type Circumstances } from '@barington/appearance';
import { reportOf } from '@barington/browser-test';
import { differenceOf, see } from '@barington/colour';
import { listViews } from '@barington/grading';
import type { Colours } from '@barington/style';

const COLOURS: Colours = {
  exposure: 0.1, temperature: 6900, tint: 4, shadows: '#5a4fc0', lights: '#e6e0ff', strength: 0.5, vividness: 1.05, look: 'none', view: 'standard', gamma: 1.05,
  curves: { all: [], red: [], green: [], blue: [] },
};
/** As much white light from all sides as makes a paint look like itself. */
const EVEN: Circumstances = { light: { sun: '#ffffff', sunStrength: 0, above: '#ffffff', below: '#ffffff', ambientStrength: Math.PI }, sun: 1, colours: undefined };
const DAY: Circumstances = { light: { sun: '#fff1d6', sunStrength: 3.1, above: '#a9c7d8', below: '#8fa6c4', ambientStrength: 1.7 }, sun: 0.72, colours: COLOURS };
const PAINTS = ['#6f9a48', '#86704a', '#b8433a', '#3f6fae', '#d9a441', '#6b4e8f', '#a9b3bc', '#5d3d28', '#14171b', '#cfc5ac'];
const between = (one: string, other: string) => differenceOf(one, other, 'everyone');

test('in even white light without a filter, a paint looks like itself', () => {
  for (const paint of PAINTS) assert.ok(between(appearanceOf(paint, EVEN), paint) < 1);
});

test('the shade is darker, and takes the colour of the sky', () => {
  for (const paint of PAINTS) assert.ok(see(appearanceOf(paint, { ...DAY, sun: 0 })).lightness < see(appearanceOf(paint, DAY)).lightness, paint);
  const red = { ...DAY, sun: 0, colours: undefined, light: { ...DAY.light, above: '#ff0000' } };
  assert.ok(see(appearanceOf('#808080', red)).hue < 40);
});

test('finds the paint for what the screen shows, with every view', () => {
  for (const view of listViews()) for (const sun of [0, 0.72]) for (const paint of PAINTS) {
    const here = { ...DAY, sun, colours: { ...COLOURS, view } }, wanted = appearanceOf(paint, here), found = paintFor(wanted, here);
    assert.ok(found.difference < 2, `${view}: ${paint} should look like ${wanted}, and ${found.paint} is off by ${found.difference}`);
    assert.ok(Math.abs(found.difference - between(appearanceOf(found.paint, here), wanted)) < 1e-9, 'tells the truth about it');
  }
});

test('says so when no paint can look like that, and comes close', () => {
  const shade = { ...DAY, sun: 0 }, { paint, difference } = paintFor('#fff04d', shade);
  assert.ok(difference > 10);
  assert.ok(difference < between(appearanceOf('#808080', shade), '#fff04d'), 'nearer than any grey');
  assert.match(paint, /^#[0-9a-f]{6}$/);
});

test('matches what three.js draws', { timeout: 30_000 }, async () => {
  const seen = await reportOf({ folder: `${import.meta.dirname}/..`, script: `
    import { Color, DirectionalLight, HemisphereLight, Mesh, MeshLambertNodeMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGPURenderer } from 'three/webgpu';
    const renderer = new WebGPURenderer({ canvas });
    await renderer.init();
    renderer.setSize(40, 40, false);
    const { sun, sunStrength, above, below, ambientStrength } = ${JSON.stringify(DAY.light)};
    const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 1, 20), ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new MeshLambertNodeMaterial());
    camera.position.set(0, 10, 0);
    camera.lookAt(0, 0, 0);
    const lamp = new DirectionalLight(sun, sunStrength);
    lamp.position.set(Math.sqrt(1 - 0.72 ** 2), 0.72, 0);
    scene.add(ground, lamp, new HemisphereLight(above, below, ambientStrength));
    const copy = Object.assign(document.createElement('canvas'), { width: 40, height: 40 }).getContext('2d', { willReadFrequently: true });
    const see = (paint) => {
      ground.material.color = new Color(paint);
      renderer.render(scene, camera);
      copy.drawImage(canvas, 0, 0);
      return '#' + [...copy.getImageData(20, 20, 1, 1).data.slice(0, 3)].map((value) => value.toString(16).padStart(2, '0')).join('');
    };
    const list = ${JSON.stringify(PAINTS)}, sunny = list.map(see);
    lamp.intensity = 0;
    report([sunny, list.map(see)]);
  ` });
  assert.ok(Array.isArray(seen));
  for (const [i, sun] of [0.72, 0].entries()) for (const [j, paint] of PAINTS.entries()) {
    const expected = appearanceOf(paint, { ...DAY, sun, colours: undefined }), drawn = String(seen[i]?.[j]);
    assert.ok(between(drawn, expected) < 2, `${paint} is drawn as ${drawn}, expected ${expected}`);
  }
});
