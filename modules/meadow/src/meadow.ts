import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import type { Meadow, MeadowDeps } from './contract.ts';
import { createPaint } from './paint.ts';

/** Metres from the middle of the world to each side. */
const REACH = 1100;

/** Two triangles at a height of exactly zero. */
function createPlane(): BufferGeometry {
  const plane = new BufferGeometry();
  plane.setAttribute('position', new Float32BufferAttribute([-REACH, 0, -REACH, -REACH, 0, REACH, REACH, 0, REACH, REACH, 0, -REACH], 3));
  plane.setAttribute('normal', new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  return plane.setIndex([0, 1, 2, 0, 2, 3]);
}

export function createMeadow(look: MeadowDeps): Meadow {
  const paint = createPaint(), object = new Mesh(createPlane(), paint.material);
  object.receiveShadow = true;
  paint.set(look);

  return {
    object,
    paint: paint.set,

    dispose() {
      object.geometry.dispose();
      paint.dispose();
    },
  };
}
