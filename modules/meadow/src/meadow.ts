import { Group } from 'three';
import type { Meadow, MeadowDeps } from './contract.ts';
import { createGrass } from './grass.ts';
import { createGround } from './ground.ts';
import { createMap } from './map.ts';

export function createMeadow({ palette, reach }: MeadowDeps): Meadow {
  const map = createMap(palette), ground = createGround(map, reach), grass = createGrass(map);
  const object = new Group();
  object.add(ground, grass);

  return {
    object,

    dispose() {
      for (const { geometry, material } of [ground, grass]) { geometry.dispose(); material.dispose(); }
      map.picture.dispose();
    },
  };
}
