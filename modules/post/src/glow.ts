import type { Texture } from 'three';
import { luminance, max, mix, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Vector2, type Node, type WebGPURenderer } from 'three/webgpu';
import type { Glow } from '@barington/style';
import { createPass, createPicture, type Size } from './pass.ts';

/** Each picture is half as large as the one before, so light spreads far for little work. */
const LEVELS = 7;
/** Light begins to glow this share below the threshold, so that nothing pops. */
const KNEE = 0.25;

type Colour = Node<'vec3'>;

/** Spreads bright light with a row of ever smaller pictures, which are then added up again from small to large. */
export function createGlow(renderer: WebGPURenderer, light: Texture) {
  const down = Array.from({ length: LEVELS }, () => createPicture()), up = Array.from({ length: LEVELS - 1 }, () => createPicture());
  const steps = down.map(() => uniform(new Vector2())), spread = uniform(0), threshold = uniform(1);

  /** Thirteen places around a pixel in five overlapping squares, which keeps small lights from flickering when they move. */
  const shrink = (from: Texture, step: Node<'vec2'>, weigh: (colour: Colour) => Colour) => {
    const at = (x: number, y: number): Colour => texture(from, uv().add(step.mul(vec2(x, y)))).rgb;
    const square = (x: number, y: number) => weigh(at(x - 1, y - 1).add(at(x + 1, y - 1)).add(at(x - 1, y + 1)).add(at(x + 1, y + 1)).div(4));
    return square(0, 0).mul(0.5).add(square(-1, -1).add(square(1, -1)).add(square(-1, 1)).add(square(1, 1)).mul(0.125));
  };
  /** Keeps what is above the threshold. One very bright pixel counts less, or it would sparkle. */
  const bright = (colour: Colour): Colour => {
    const most = max(colour.r, colour.g, colour.b), knee = threshold.mul(KNEE).add(1e-4), soft = most.sub(threshold).add(knee).clamp(0, knee.mul(2));
    const kept = max(soft.mul(soft).div(knee.mul(4)), most.sub(threshold)).div(max(most, 1e-4));
    return colour.mul(kept).div(luminance(colour).mul(0.1).add(1));
  };
  const widen = (from: Texture, step: Node<'vec2'>): Colour => {
    let sum: Colour = vec3(0);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) sum = sum.add(texture(from, uv().add(step.mul(vec2(x, y)))).rgb.mul((2 - Math.abs(x)) * (2 - Math.abs(y)) / 16));
    return sum;
  };

  const downs = down.map((_, i) => createPass(renderer, vec4(shrink(i ? down[i - 1].texture : light, steps[i].div(2), i ? (colour) => colour : bright), 1)));
  /** What is larger is mixed with what is smaller, which comes from one step further. The last step up is done while showing. */
  const smaller = (i: number) => i + 1 < LEVELS - 1 ? up[i + 1].texture : down[i + 1].texture;
  const ups = up.map((_, i) => i ? createPass(renderer, vec4(mix(texture(down[i].texture, uv()).rgb, widen(smaller(i), steps[i + 1]), spread), 1)) : undefined);

  return {
    at(place: Node<'vec2'>): Colour {
      let soft: Colour = vec3(0);
      for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) soft = soft.add(texture(smaller(0), place.add(steps[1].mul(vec2(x, y)))).rgb.div(4));
      return mix(texture(down[0].texture, place).rgb, soft, spread);
    },

    draw({ width, height }: Size, { size, threshold: least }: Glow) {
      spread.value = 0.25 + 0.7 * size;
      threshold.value = least;
      for (let i = 0; i < LEVELS; i++) {
        const wide = Math.max(1, Math.round(width / 2 ** (i + 1))), high = Math.max(1, Math.round(height / 2 ** (i + 1)));
        down[i].setSize(wide, high);
        up[i]?.setSize(wide, high);
        steps[i].value.set(1 / wide, 1 / high);
        downs[i].draw(down[i]);
      }
      for (let i = up.length - 1; i >= 0; i--) ups[i]?.draw(up[i]);
    },

    dispose() { for (const one of [...down, ...up, ...downs, ...ups]) one?.dispose(); },
  };
}
