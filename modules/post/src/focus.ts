import type { Texture } from 'three';
import { cos, float, Fn, luminance, max, min, mix, screenCoordinate, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { NormalBlending, Vector2, type Node, type WebGPURenderer } from 'three/webgpu';
import type { Focus } from '@barington/style';
import type { Eye } from './eye.ts';
import { createPass, createPicture, type Size } from './pass.ts';

/** The widest blur, as a share of the height of the picture. */
const WIDEST = 0.028;
/** Places around each pixel that are mixed, in a spiral. It is denser in the middle, where a slight blur finds all it has. */
const PLACES = 32;
/** 0.5 spreads the places evenly, and 1 puts as many near the middle as far from it. */
const DENSER = 0.65;
const GOLDEN = 2.39996323;
/** How far neighbours turn the spiral, which is no fraction of a full turn. */
const TURN = 1.7;
/** The largest distance that fits in the picture that remembers it. */
const FURTHEST = 60_000;
/** Share of the way that the focus moves with each picture, like an eye that needs a moment. */
const PACE = 0.12;

/** Depth of field, which focuses by itself on what is in the middle of the picture. */
export function createFocus(renderer: WebGPURenderer, eye: Eye, light: Texture) {
  const middle = createPicture(), ready = createPicture(), blurred = createPicture();
  const pace = uniform(1), pixels = uniform(0), depth = uniform(0), widest = uniform(0), aspect = uniform(1), pixel = uniform(new Vector2());

  /** How blurred something at this distance is, from -1, much nearer, to 1, much further. */
  const blurAt = (metres: Node<'float'>) => {
    const focus = texture(middle.texture, vec2(0.5)).r, apart = metres.sub(focus).div(max(metres, focus)).toVar();
    return apart.abs().sub(depth).mul(2).clamp(0, 1).mul(apart.sign());
  };

  /** The edge of something sharp is a mix of it and what is behind it, so next to something sharp nothing is blurred. */
  const calmest = (middle: Node<'float'>, ...others: readonly Node<'float'>[]) => others.reduce((least, one) => min(least, one.abs()), middle.abs()).mul(middle.sign());

  /** One pixel that remembers the distance of the nearest thing around the middle. An average would focus on nothing at all. */
  const aim = Fn(() => {
    let nearest: Node<'float'> = float(1e6);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) nearest = min(nearest, eye.distanceAt(vec2(0.5).add(vec2(x, y).mul(0.02))));
    return vec4(min(nearest, FURTHEST), 0, 0, pace);
  });
  /** Half the size. Where something sharp is next to something blurred, only the blurred counts, or sharp things would get a rim. */
  const prepare = Fn(() => {
    const around = [-1.5, -0.5, 0.5, 1.5], places = [vec2(-0.5, -0.5), vec2(0.5, -0.5), vec2(-0.5, 0.5), vec2(0.5, 0.5)];
    const seen = around.map((y) => around.map((x) => blurAt(eye.distanceAt(uv().add(vec2(x, y).mul(pixel)))).toVar()));
    const blurs = [[1, 1], [1, 2], [2, 1], [2, 2]].map(([y, x]) => calmest(seen[y][x], seen[y - 1][x], seen[y + 1][x], seen[y][x - 1], seen[y][x + 1]).toVar()), [a, b, c, d] = blurs;
    const nearest = min(min(a, b), min(c, d)), furthest = max(max(a, b), max(c, d)), most = nearest.lessThan(-0.02).select(nearest, furthest).toVar();
    let sum: Node<'vec3'> = vec3(0), total: Node<'float'> = float(0);
    places.forEach((place, i) => {
      // One very bright pixel counts less, or it would become a bright disc.
      const colour = texture(light, uv().add(place.mul(pixel))).rgb.toVar(), share = blurs[i].sub(most).abs().mul(4).oneMinus().max(0.001).div(luminance(colour).add(1)).toVar();
      sum = sum.add(colour.mul(share));
      total = total.add(share);
    });
    return vec4(sum.div(total), most);
  });

  /** Mixes what is around, as far as it is blurred. Also works out how much near things cover what is behind them. */
  const gather = Fn(() => {
    const here = texture(ready.texture, uv()).toVar(), own = here.a.abs().toVar(), total = own.add(0.01).div(PLACES).toVar(), sum = here.rgb.mul(total).toVar(), near = float(0).toVar();
    // What is sharp is not shown from this picture, so there the blur of what is behind it may go on.
    const most = mix(1, own.mul(2), smoothstep(0, 0.2, own)).toVar();
    // Each of four neighbours looks at other places, and showing them brings the four together.
    const tile = screenCoordinate.xy.floor().mod(2), turn = tile.x.add(tile.y.mul(2)).toVar(), across = vec2(cos(turn.mul(TURN)), sin(turn.mul(TURN))).mul(widest).toVar(), up = vec2(across.y.negate(), across.x).toVar();
    for (let i = 1; i <= PLACES; i++) {
      const along = float(i).sub(turn.div(4)).div(PLACES).toVar(), far = along.pow(DENSER).toVar(), way = across.mul(Math.cos(i * GOLDEN)).add(up.mul(Math.sin(i * GOLDEN)));
      const there = texture(ready.texture, uv().add(way.mul(far).div(vec2(aspect, 1)))).toVar();
      const size = there.a.greaterThan(here.a).select(min(there.a, most), there.a.abs()), share = smoothstep(far.sub(0.12), far.add(0.12), size).mul(along.pow(2 * DENSER - 1)).toVar();
      sum.addAssign(there.rgb.mul(share));
      total.addAssign(share);
      near.addAssign(there.a.lessThan(-0.02).select(share, 0));
    }
    return vec4(sum.div(total), near.div(PLACES / 2 / (2 * DENSER)).clamp(0, 1));
  });

  const passes = [createPass(renderer, aim(), NormalBlending), createPass(renderer, prepare()), createPass(renderer, gather())] as const;
  let isNew = true;

  return {
    /** The light with what is out of focus blurred: a little from the picture at half the size, and more from the one at a quarter. */
    mixInto(sharp: Node<'vec3'>, place: Node<'vec2'>): Node<'vec3'> {
      let soft: Node<'vec4'> = vec4(0);
      // Half a pixel of the small picture to every side, so that four neighbours count the same.
      for (const x of [-2, 2]) for (const y of [-2, 2]) soft = soft.add(texture(blurred.texture, place.add(vec2(x, y).mul(pixel))).div(4));
      soft = soft.toVar();
      const at = (x: number, y: number) => blurAt(eye.distanceAt(place.add(vec2(x, y).mul(pixel))));
      const wide = calmest(at(0, 0).toVar(), at(1, 0), at(-1, 0), at(0, 1), at(0, -1)).abs().mul(pixels).toVar();
      const slight = mix(sharp, texture(ready.texture, place).rgb, smoothstep(0.4, 1.5, wide));
      return mix(slight, soft.rgb, max(smoothstep(1.5, 5, wide), soft.a.mul(smoothstep(1.5, 5, pixels))));
    },

    draw({ width, height }: Size, { blur: amount, depth: sharp }: Focus) {
      pace.value = isNew ? 1 : PACE;
      isNew = false;
      widest.value = WIDEST * amount;
      pixels.value = WIDEST * amount * height;
      depth.value = sharp;
      aspect.value = width / height;
      pixel.value.set(1 / width, 1 / height);
      ready.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      blurred.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
      const { autoClear } = renderer;
      renderer.autoClear = false;
      passes[0].draw(middle);
      renderer.autoClear = autoClear;
      passes[1].draw(ready);
      passes[2].draw(blurred);
    },

    dispose() { for (const one of [middle, ready, blurred, ...passes]) one.dispose(); },
  };
}
