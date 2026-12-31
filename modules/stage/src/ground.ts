import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three';
import { mix, positionView, positionWorld, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { drawPattern } from '@barington/patterns';
import type { Palette } from '@barington/style';

const SIZE = 512;

/** A meadow from one generated picture, laid over itself at many sizes so that the repeats do not show. */
export function createGround(palette: Palette): MeshLambertNodeMaterial {
  const { values } = drawPattern({ kind: 'soil', size: SIZE });
  const picture = new DataTexture(Uint8Array.from(values, (value) => Math.round(value * 255)), SIZE, SIZE, RedFormat);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 8;
  picture.needsUpdate = true;

  /** The picture, this many metres wide and turned, so that no two layers repeat along the same line. */
  const layer = (metres: number, turn: number) => {
    const { x, z } = positionWorld, along = Math.cos(turn) / metres, across = Math.sin(turn) / metres;
    return texture(picture, vec2(x.mul(along).sub(z.mul(across)), x.mul(across).add(z.mul(along)))).r;
  };
  // Small detail fades to its average with distance. Otherwise the eye finds the repeats.
  const blades = mix(layer(0.83, 0.4).mul(0.55).add(layer(3.7, 1.3).mul(0.45)), 0.5, smoothstep(15, 90, positionView.z.negate()));
  const tufts = layer(23, 2.2).mul(0.5).add(layer(61, 0.9).mul(0.5));
  const fields = layer(137, 1.9).mul(0.5).add(layer(311, 0.2).mul(0.5));
  const grass = uniform(new Color(palette.ground)), dry = uniform(new Color(palette.ground).lerp(new Color(palette.sun), 0.28)), earth = uniform(new Color(palette.ground).lerp(new Color('#4a3626'), 0.72));
  const material = new MeshLambertNodeMaterial();
  const meadow = mix(grass.mul(0.72), dry, smoothstep(0.3, 0.7, fields.mul(0.5).add(tufts.mul(0.5))));
  const bare = smoothstep(0.58, 0.72, tufts.add(blades.sub(0.5).mul(0.25)));
  material.colorNode = mix(meadow, earth, bare.mul(0.6)).mul(blades.mul(1.1).add(0.45));
  material.addEventListener('dispose', () => picture.dispose());
  return material;
}
