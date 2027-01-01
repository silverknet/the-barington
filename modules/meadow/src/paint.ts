import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three';
import { mix, positionWorld, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { chance } from '@barington/chance';
import { drawPattern } from '@barington/patterns';
import type { MeadowDeps } from './contract.ts';

const POINTS = 256;
/** How many strokes, one after the other, and how many spots fit on one picture. */
const STROKES_ACROSS = 5;
const SPOTS_ACROSS = 6;
/** How much brush strokes push the edge of a bare spot in and out. */
const ROUGH = 0.07;
/** Half the width of the softest and the sharpest edge, in heights of the clouds. */
const SOFTEST = 0.13;
const SHARPEST = 0.002;
/** Places that are looked at to find out how high the clouds are. */
const PROBES = 4096;
/** One number per use of chance. */
const ONE = 71;
const OTHER = 72;
const BRUSH = 73;

/** A picture that repeats, with half-sized numbers so that wide soft edges stay smooth. */
function pictureOf(values: ArrayLike<number>): DataTexture {
  const picture = new DataTexture(Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value)), POINTS, POINTS, RedFormat, HalfFloatType);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return picture;
}

/** One colour with lighter strokes, and bare spots in a second colour. Nothing is darker or has a third colour. */
export function createPaint() {
  const clouds = drawPattern({ kind: 'clouds', size: POINTS }).values, brush = drawPattern({ kind: 'strokes', size: POINTS }).values;
  const cloudPicture = pictureOf(clouds), brushPicture = pictureOf(brush);
  const pick = (values: ArrayLike<number>, probe: number, use: number) => values[Math.floor(chance(probe, 0, use) * values.length)];
  /** How high it is at many places, from low to high. So we know how high the top tenth begins. */
  const heights = Float32Array.from({ length: PROBES }, (_, i) => (pick(clouds, i, ONE) + pick(clouds, i, OTHER)) / 2 + (pick(brush, i, BRUSH) - 0.5) * ROUGH).sort();

  const grass = uniform(new Color()), earth = uniform(new Color());
  const strokes = uniform(0), strokeTile = uniform(1), spotTile = uniform(1), from = uniform(0), width = uniform(0);

  /** A picture that covers this many metres, turned so that two of them never repeat along the same line. */
  const layer = (picture: DataTexture, metres: typeof strokeTile, times: number, turn: number) => {
    const { x, z } = positionWorld, c = Math.cos(turn) / times, s = Math.sin(turn) / times;
    return texture(picture, vec2(x.mul(c).sub(z.mul(s)), x.mul(s).add(z.mul(c))).div(metres)).r;
  };
  const painted = layer(brushPicture, strokeTile, 1, 0.35).mul(0.6).add(layer(brushPicture, strokeTile, 1.9, 1.25).mul(0.4));
  const height = layer(cloudPicture, spotTile, 1, 0.5).add(layer(cloudPicture, spotTile, 1.37, 2.1)).div(2).add(layer(brushPicture, strokeTile, 1, 0.35).sub(0.5).mul(ROUGH));
  // Never sharper than a pixel, or edges would flicker.
  const soft = width.max(height.fwidth().mul(0.6));

  const material = new MeshLambertNodeMaterial();
  material.colorNode = mix(grass, earth, smoothstep(from.sub(soft), from.add(soft), height)).mul(painted.mul(strokes).add(1));

  return {
    material,

    set({ palette, painting }: MeadowDeps) {
      grass.value.set(palette.ground);
      earth.value.set(painting.earth);
      strokes.value = painting.strokes;
      strokeTile.value = painting.strokeLength * STROKES_ACROSS;
      spotTile.value = painting.spotSize * SPOTS_ACROSS;
      width.value = SHARPEST + (SOFTEST - SHARPEST) * painting.softness;
      // Without bare spots, not even the soft edge of one may show.
      from.value = painting.bare > 0 ? heights[Math.floor((1 - painting.bare) * (PROBES - 1))] : 9;
    },

    dispose() {
      for (const one of [material, cloudPicture, brushPicture]) one.dispose();
    },
  };
}
