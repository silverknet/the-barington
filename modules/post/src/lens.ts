import { FloatType, NearestFilter } from 'three';
import { Fn, log, min, texture, uniform, vec2, vec4 } from 'three/tsl';
import { Vector4, type WebGPURenderer } from 'three/webgpu';
import type { Focus } from '@barington/style';
import type { Eye } from './eye.ts';
import { createPass, createPicture } from './pass.ts';

/** How far around the middle the lens looks for something, as a share of the picture. */
const AROUND = 0.02;
/** A lens is as good as there after this many turns of its spring. */
const ARRIVED = 4;
/** What is left of the brake when the lens swings the most. */
const LOOSEST = 0.22;

/**
 * Focuses by itself on the nearest thing in the middle of the picture, like a hand that turns a ring.
 * It is a spring, worked out exactly, so it moves the same at every frame rate. The distance lives on the graphics card, because asking for it would take several pictures.
 */
export function createLens(renderer: WebGPURenderer, eye: Eye) {
  /** One pixel each, with the logarithm of the distance and its speed. They take turns, as no picture can be read while it is drawn. */
  const [one, other] = [0, 1].map(() => createPicture({ type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter }));
  const before = texture(one.texture, vec2(0.5)), now = texture(other.texture, vec2(0.5)), spring = uniform(new Vector4());

  const aim = Fn(() => {
    // An average of near and far would focus on nothing at all.
    const places = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => eye.distanceAt(vec2(0.5 + x * AROUND, 0.5 + y * AROUND))));
    const goal = log(places.reduce((nearest, place) => min(nearest, place))).toVar(), away = before.r.sub(goal);
    return vec4(goal.add(away.mul(spring.x)).add(before.g.mul(spring.y)), away.mul(spring.z).add(before.g.mul(spring.w)), 0, 1);
  });
  const pass = createPass(renderer, aim());
  let isNew = true, next = one, last = other;

  return {
    /** Metres to what is sharp. */
    distance: now.r.exp(),

    draw({ seconds: needed, swing }: Focus, seconds: number) {
      const brake = 1 - (1 - LOOSEST) * swing, pull = ARRIVED / Math.max(needed, 1e-3), turn = pull * Math.sqrt(1 - brake * brake);
      const fade = Math.exp(-brake * pull * seconds), straight = turn ? Math.cos(turn * seconds) : 1, across = turn ? Math.sin(turn * seconds) / turn : seconds;
      // The first picture is sharp at once.
      if (isNew) spring.value.set(0, 0, 0, 0);
      else spring.value.set(fade * (straight + brake * pull * across), fade * across, -fade * pull * pull * across, fade * (straight - brake * pull * across));
      isNew = false;
      [next, last] = [last, next];
      before.value = last.texture;
      pass.draw(next);
      now.value = next.texture;
    },

    dispose() { for (const part of [one, other, pass]) part.dispose(); },
  };
}
