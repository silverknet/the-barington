import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Material, Mesh, type Object3D } from 'three';
import { createMeadow } from '@barington/meadow';
import budget from '../budget.json' with { type: 'json' };

const palette = { sky: '#a0c0e0', ground: '#608040', sun: '#ffffff', shade: '#8090a0', teams: ['#ff0000', '#0000ff'] };
const painting = { earth: '#806040', strokes: 0.1, strokeLength: 4, bare: 0.1, spotSize: 6, softness: 0.3 };

const meshesIn = (object: Object3D) => {
  const meshes: Mesh[] = [];
  object.traverse((part) => { if (part instanceof Mesh) meshes.push(part); });
  return meshes;
};

test('is flat, so that units stand on it, and reaches further than anyone can see', () => {
  const { min, max } = new Box3().setFromObject(createMeadow({ palette, painting }).object);
  assert.ok(Math.abs(min.y) < 1e-6 && Math.abs(max.y) < 1e-6, `from ${min.y} to ${max.y}`);
  assert.ok(Math.max(min.x, min.z) < -900 && Math.min(max.x, max.z) > 900);
});

test('lies in the shade of what stands on it, but casts none', () => {
  const meshes = meshesIn(createMeadow({ palette, painting }).object);
  assert.ok(meshes.length > 0 && meshes.every(({ receiveShadow, castShadow }) => receiveShadow && !castShadow));
});

test('frees what it used', () => {
  const meadow = createMeadow({ palette, painting }), meshes = meshesIn(meadow.object);
  let left = meshes.length * 2;
  for (const { geometry, material } of meshes) {
    assert.ok(material instanceof Material);
    geometry.addEventListener('dispose', () => left--);
    material.addEventListener('dispose', () => left--);
  }
  meadow.dispose();
  assert.equal(left, 0);
});

test('what it draws, and the time to prepare it, stay within budget', () => {
  const times = [0, 1, 2].map(() => { const start = performance.now(); createMeadow({ palette, painting }); return performance.now() - start; });
  const meshes = meshesIn(createMeadow({ palette, painting }).object);
  const triangles = meshes.reduce((sum, { geometry }) => sum + (geometry.index?.count ?? NaN) / 3, 0);
  assert.ok(meshes.length <= budget.drawCalls && triangles <= budget.triangles, `${meshes.length} draw calls and ${triangles} triangles`);
  assert.ok(Math.min(...times) < budget.startMs, `${Math.min(...times).toFixed(0)} ms, budget is ${budget.startMs} ms`);
});
