import { WebGLCoordinateSystem, type Camera, type DepthTexture } from 'three';
import { int, texture, uniform } from 'three/tsl';
import { Vector2, type Node } from 'three/webgpu';

/** Share of the picture that keeps a place inside of it. */
const EDGE = 2e-4;

/** What turns a place in the picture and its depth into a place in front of the camera. */
export function createEye(depth: DepthTexture) {
  const top = uniform(1), shift = uniform(0), slope = uniform(new Vector2(1, 1));
  return {
    /** Metres to the side and up at a distance of one metre, at the edges of the picture. */
    slope,
    /** Metres to where the camera sees no more. Just before it, so that the sky lies beyond. */
    horizon: top.div(shift.add(1)).mul(0.999),
    /** Metres from the camera. */
    distanceAt: (place: Node<'vec2'>) => top.div(texture(depth, place.clamp(EDGE, 1 - EDGE)).level(int(0)).r.add(shift)),

    look({ projectionMatrix: { elements }, coordinateSystem }: Camera) {
      // WebGL counts depth from -1 to 1 before it stores it from 0 to 1.
      const range = coordinateSystem === WebGLCoordinateSystem ? 2 : 1;
      top.value = elements[14] / range;
      shift.value = (elements[10] + 1 - range) / range;
      slope.value.set(1 / elements[0], 1 / elements[5]);
    },
  };
}

export type Eye = ReturnType<typeof createEye>;
