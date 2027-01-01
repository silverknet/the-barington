import { ClampToEdgeWrapping, Data3DTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { log2, texture3D, uniform } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { bakeTable } from '@barington/grading';
import type { Colours } from '@barington/style';

const SIZE = 33;

/** All the colour work, baked into a cube of colours that the graphics card looks up. */
export function createTable() {
  const numbers = new Uint16Array(SIZE ** 3 * 4), cube = new Data3DTexture(numbers, SIZE, SIZE, SIZE), soft = uniform(1), stops = uniform(1);
  cube.format = RGBAFormat;
  cube.type = HalfFloatType;
  cube.minFilter = cube.magFilter = LinearFilter;
  cube.wrapS = cube.wrapT = cube.wrapR = ClampToEdgeWrapping;
  cube.unpackAlignment = 1;

  return {
    /** From light to what the screen shows. */
    show: (light: Node<'vec3'>): Node<'vec3'> => texture3D(cube, log2(light.max(0).div(soft).add(1)).div(stops).clamp(0, 1).mul((SIZE - 1) / SIZE).add(0.5 / SIZE), 0).rgb.min(1),

    set(colours: Colours) {
      const table = bakeTable(colours, SIZE);
      for (let i = 0; i < numbers.length; i++) numbers[i] = DataUtils.toHalfFloat(table.values[i]);
      soft.value = table.soft;
      stops.value = table.stops;
      cube.needsUpdate = true;
    },

    dispose() { cube.dispose(); },
  };
}
