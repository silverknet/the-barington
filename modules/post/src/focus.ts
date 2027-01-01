import type { Texture } from 'three';
import { float, Fn, If, int, Loop, luminance, max, min, mix, outputStruct, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4, vertexStage } from 'three/tsl';
import { Vector2, type Node, type WebGPURenderer } from 'three/webgpu';
import type { Focus } from '@barington/style';
import type { Eye } from './eye.ts';
import { createLens } from './lens.ts';
import { createPass, createPicture, type Pass, type Size } from './pass.ts';

/** The widest blur, as a share of the height of the picture. */
const WIDEST = 0.028;
/** The blur is worked out in a picture about this high. So it costs and looks the same on every screen. */
const ROWS = 480;
/** What a lens of 35 degrees sees to one side at one metre. With this lens, the depth that stays sharp is a share of the distance. */
const USUAL_SLOPE = 0.3153;
/** Blur that counts as none, as a share of the widest. */
const NONE = 0.02;
/** Rings of places that look for blur that comes from elsewhere: how far away, as a share of the widest blur, and how many places. */
const PROBES: readonly (readonly [number, number])[] = Object.freeze([[0.95, 8], [0.6, 5], [0.3, 3]] as const);
/** A pixel knows enough about the blur around it once it found a share of one divided by this. */
const ENOUGH = 50;
/** From this blur on, in pixels of the small picture, only that one counts. */
const WIDE = 1.25;
/** How soft the rim of a disc is, in pixels of the small picture. */
const SOFT = 1;
/** The turn between two places that spreads them over a disc, as in a sunflower. */
const SUNFLOWER = 2.39996323;
/** Places for a blur of a few pixels, which comes straight from the sharp picture. */
const SLIGHT = 8;
/** How much less a very bright pixel counts, against flicker. More would also dim lights that are only partly inside a pixel. */
const HELD_BACK = 0.2;
/** How much brighter than it is a bright spot gets at the most, where the blur is the widest. */
const SPARKLE = 6;

/** What the shade in corners leaves of the light at a place. */
export type ShadeAt = (place: Node<'vec2'>) => Node<'float'>;

/** Depth of field. It does as much as the blur needs: nothing for what is sharp, and more the wider it gets. */
export function createFocus(renderer: WebGPURenderer, eye: Eye, light: Texture) {
  const lens = createLens(renderer, eye), ready = createPicture(), blurred = createPicture({ count: 2 });
  const depth = uniform(0), sparkle = uniform(0), pixel = uniform(new Vector2()), texel = uniform(new Vector2()), inner = uniform(new Vector2()), outer = uniform(new Vector2()), quarter = uniform(new Vector2());
  /** The widest blur in pixels of the picture, and of the small one. And how many pixels fit into a small one. */
  const pixels = uniform(0), texels = uniform(1), times = uniform(1);
  const focused = vertexStage(lens.distance);

  /** How blurred something at this distance is, from -1, much nearer, to 1, much further. */
  const blurAt = (metres: Node<'float'>) => {
    const apart = metres.sub(focused).div(max(metres, focused)).mul(USUAL_SLOPE).div(eye.slope.y).toVar();
    return apart.abs().sub(depth).mul(2).clamp(0, 1).mul(apart.sign());
  };
  const calmest = (list: readonly Node<'float'>[]) => list.slice(1).reduce((least: Node<'float'>, one) => min(least, one.abs()), list[0].abs());
  const near = (picture: Texture, place: Node<'vec2'>) => texture(picture, place).level(int(0));
  /** From 0 to 1, how much of a blur comes from the small picture. */
  const bigness = (wide: Node<'float'>) => smoothstep(times.mul(0.75), times.mul(WIDE), wide);

  /** Small. Where something sharp is next to something blurred, only the blurred counts, or sharp things would get a rim. */
  const prepare = (shadeAt?: ShadeAt) => Fn(() => {
    const corners = [vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1)];
    const inside = corners.map((corner) => ({
      blur: blurAt(eye.distanceAt(uv().add(corner.mul(inner)))).toVar(), place: uv().add(corner.mul(quarter)), beyond: blurAt(eye.distanceAt(uv().add(corner.mul(outer)))),
    }));
    // The edge of something sharp is a mix of it and of what is behind. So a part counts only as far as all around it is blurred: the parts beside it, and what is beyond the corner. Reading more depth costs more than all the rest.
    const parts = inside.map(({ blur, place, beyond }, i) => ({ place, blur: calmest([blur, beyond, inside[i ^ 1].blur, inside[i ^ 2].blur]).mul(blur.sign()).toVar() }));
    const [a, b, c, d] = parts.map(({ blur }) => blur), nearest = min(min(a, b), min(c, d)), furthest = max(max(a, b), max(c, d)), most = nearest.lessThan(-NONE).select(nearest, furthest).toVar();
    let sum: Node<'vec3'> = vec3(0), total: Node<'float'> = float(0);
    for (const { blur, place } of parts) {
      const colour = near(light, place).rgb.mul(shadeAt ? shadeAt(place) : 1).toVar(), bright = luminance(colour).toVar();
      // One very bright pixel counts less, or it would flicker. Unless it may sparkle.
      const share = blur.sub(most).abs().mul(4).oneMinus().max(0.001).div(bright.mul(sparkle.oneMinus()).mul(HELD_BACK).add(1)).toVar();
      sum = sum.add(colour.mul(smoothstep(0.8, 3, bright).mul(blur.abs()).mul(sparkle).mul(SPARKLE).add(1)).mul(share));
      total = total.add(share);
    }
    return vec4(sum.div(total), most);
  })();

  /**
   * Mixes what is around, each as far as it is blurred, into two pictures: what lies in front of everything sharp, and what is behind it.
   * Alpha is how much of the place the first one covers, and how much the second one knows, up to 2 where everything is so blurred that only it counts. Both colours are already multiplied by it.
   * Every pixel reads only every second one. Any four neighbours together read each exactly once, so showing them together gives even discs.
   */
  const ahead = vec4(0).toVar(), behind = vec4(0).toVar(), gather = Fn(() => {
    const here = near(ready.texture, uv()).toVar(), own = here.a.abs().mul(texels).toVar(), isNear = here.a.lessThan(-NONE).toVar();
    const reach = own.toVar();
    for (const [away, places] of PROBES) for (let i = 0; i < places; i++) {
      const angle = (i / places + away) * Math.PI * 2, there = near(ready.texture, uv().add(vec2(Math.cos(angle), Math.sin(angle)).mul(texels).mul(away).mul(texel))).a.toVar();
      // What is near may cover this place even if it is less blurred than it is far from here: there may be more of it in between.
      reach.assign(max(reach, there.lessThan(-NONE).or(there.greaterThan(away * 0.9)).select(there.abs().mul(texels), 0)));
    }
    /** The light of one pixel at this distance, from a disc this wide. All of its pixels together give one. */
    const shareOf = (far: Node<'float'>, size: Node<'float'>) => smoothstep(far.sub(SOFT), far.add(SOFT), size).div(size.mul(size).mul(Math.PI / 4).max(1));
    const knows = own.mul(2).clamp(0, 1).toVar();
    ahead.assign(vec4(0));
    behind.assign(vec4(here.rgb, 1).mul(knows));
    If(reach.greaterThan(0.5), () => {
      // What is behind something does not spill over it much further than that is blurred itself.
      const limit = mix(texels, own.mul(2), smoothstep(0, 1, own)).toVar(), rim = reach.add(SOFT).toVar(), rows = int(rim.div(2)).toVar();
      const front = vec4(0).toVar(), back = vec4(here.rgb, 1).mul(knows).mul(1e-3).toVar();
      Loop({ start: rows.negate(), end: rows, type: 'int', condition: '<=' }, ({ i: row }) => {
        const y = float(row).mul(2).toVar(), columns = int(sqrt(rim.mul(rim).sub(y.mul(y)).max(0)).div(2)).toVar();
        Loop({ start: columns.negate(), end: columns, type: 'int', condition: '<=' }, ({ i: column }) => {
          const way = vec2(float(column).mul(2), y).toVar(), far = way.length().toVar(), there = near(ready.texture, uv().add(way.mul(texel))).toVar(), size = there.a.mul(texels).toVar();
          If(there.a.lessThan(-NONE), () => { front.addAssign(vec4(there.rgb, 1).mul(shareOf(far, size.negate()))); }).Else(() => {
            // Behind something near and blurred, everything around shows through its edge. Otherwise only what is blurred itself.
            back.addAssign(vec4(there.rgb, 1).mul(isNear.select(shareOf(far, own), there.a.greaterThan(NONE).select(shareOf(far, min(size, limit)), 0))));
          });
        });
      });
      const cover = isNear.select(front.a.div(front.a.add(back.a).max(1e-5)), front.a.min(1)).mul(bigness(reach.mul(times)));
      ahead.assign(front.div(front.a.max(1e-5)).mul(cover));
      behind.assign(back.div(back.a.max(1e-5)).mul(max(knows, back.a.mul(ENOUGH).min(1))));
    });
    behind.mulAssign(own.greaterThan(WIDE).select(2, 1));
    return ahead;
  });
  const gathers = createPass(renderer, outputStruct(gather(), behind)), prepares = new Map<boolean, Pass>();

  return {
    /** The light with what is out of focus blurred: a little straight from the sharp picture, and more from the small one. */
    mixInto: (sharp: Node<'vec3'>, place: Node<'vec2'>, shade: Node<'float'>): Node<'vec3'> => Fn(() => {
      const result = sharp.toVar(), [fore, rear] = blurred.textures, cover = near(fore, place).a.toVar(), known = near(rear, place).a.toVar(), big = known.greaterThan(1.99).select(float(1), 0).toVar();
      // Half a pixel of the small picture to every side, so that four neighbours count the same.
      const soften = (picture: Texture) => [vec2(-0.5, -0.5), vec2(0.5, -0.5), vec2(-0.5, 0.5), vec2(0.5, 0.5)].reduce((sum: Node<'vec4'>, way) => sum.add(near(picture, place.add(way.mul(pixel).mul(times))).div(4)), vec4(0)).toVar();
      // Reading depth is slow, so only where a little blur, or the edge of something, is possible.
      If(cover.add(known).greaterThan(0).and(known.lessThanEqual(1.99)), () => {
        const seen = [vec2(0, 0), vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1)].map((way) => blurAt(eye.distanceAt(place.add(way.mul(pixel)))).toVar());
        // The edge of something near is as blurred as that is. Any other edge is as sharp as the sharper side.
        const nearest = seen.slice(1).reduce((least: Node<'float'>, one) => min(least, one), seen[0]).toVar();
        const wide = nearest.lessThan(-NONE).select(nearest.negate(), calmest(seen)).mul(pixels).toVar();
        big.assign(bigness(wide));
        If(wide.greaterThan(0.4).and(big.lessThan(1)), () => {
          let sum: Node<'vec3'> = vec3(0);
          for (let i = 0; i < SLIGHT; i++) sum = sum.add(near(light, place.add(vec2(Math.cos(i * SUNFLOWER), Math.sin(i * SUNFLOWER)).mul(Math.sqrt((i + 0.5) / SLIGHT)).mul(wide).mul(pixel))).rgb);
          result.assign(mix(result, sum.div(SLIGHT).mul(shade), smoothstep(0.4, 1, wide)));
        });
      });
      If(big.greaterThan(0), () => {
        const back = soften(rear);
        result.assign(mix(result, back.rgb.div(back.a.max(1e-3)), big.mul(back.a.mul(4).min(1))));
      });
      If(cover.greaterThan(0), () => {
        const front = soften(fore);
        result.assign(result.mul(front.a.oneMinus()).add(front.rgb));
      });
      return result;
    })(),

    draw({ width, height }: Size, focus: Focus, seconds: number, shadeAt?: ShadeAt) {
      const divide = Math.max(2, Math.round(height / ROWS)), wide = Math.ceil(width / divide), high = Math.ceil(height / divide), { blur } = focus;
      depth.value = focus.depth;
      sparkle.value = focus.sparkle;
      pixels.value = WIDEST * blur * height;
      texels.value = pixels.value / divide;
      times.value = divide;
      pixel.value.set(1 / width, 1 / height);
      texel.value.set(1 / wide, 1 / high);
      inner.value.copy(pixel.value).multiplyScalar(divide * 0.1875);
      outer.value.copy(pixel.value).multiplyScalar(divide / 2 + 0.25);
      quarter.value.copy(pixel.value).multiplyScalar(divide / 4);
      ready.setSize(wide, high);
      blurred.setSize(wide, high);
      lens.draw(focus, seconds);
      const isShaded = shadeAt !== undefined;
      let prepared = prepares.get(isShaded);
      if (!prepared) prepares.set(isShaded, prepared = createPass(renderer, prepare(shadeAt)));
      prepared.draw(ready);
      gathers.draw(blurred);
    },

    dispose() { for (const one of [lens, ready, blurred, gathers, ...prepares.values()]) one.dispose(); },
  };
}
