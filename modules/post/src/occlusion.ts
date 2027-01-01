import { acos, cos, cross, dot, float, Fn, length, max, min, mix, normalize, screenCoordinate, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Vector2, type Node, type WebGPURenderer } from 'three/webgpu';
import type { Occlusion } from '@barington/style';
import type { Eye } from './eye.ts';
import { createPass, createPicture, type Size } from './pass.ts';

/** Directions in which every pixel looks for what stands in the way of light, and how often in each. */
const DIRECTIONS = 2;
const STEPS = 4;
/** Each pixel in a square this wide looks at different places. A blur of the same size then brings them together. */
const TILE = 4;
/** Shade never reaches further than this share of the height of the picture, or close things would cost a lot. */
const WIDEST = 0.25;
/** The picture only shows the front of things, so what is hidden is missing. These make up for it. They come from Intel's XeGTAO, which compared them with real light. */
const WIDER = 1.457;
const DARKER = 2.2;
/** Share of the radius over which shade fades out. */
const FADE = 0.615;

/**
 * Ground truth ambient occlusion, by Jimenez and others: in a few directions it finds how high the surroundings stand
 * on both sides, and works out exactly how much of the sky is left between them.
 */
export function createOcclusion(renderer: WebGPURenderer, eye: Eye) {
  const raw = createPicture(), smooth = createPicture(), radius = uniform(1), step = uniform(new Vector2()), pixel = uniform(new Vector2()), aspect = uniform(1);

  /** The place in front of the camera that is seen here. */
  const placeAt = (near: Node<'vec2'>) => {
    // Depth is known for the middle of each pixel, and next to it a slope would be higher or lower.
    const place = near.div(pixel).add(0.25).floor().add(0.5).mul(pixel).toVar();
    return vec3(place.mul(2).sub(1).mul(eye.slope), -1).mul(eye.distanceAt(place));
  };

  const look = Fn(() => {
    const here = uv(), place = placeAt(here).toVar(), metres = place.z.negate().toVar(), towardsEye = normalize(place.negate()).toVar();
    /** Towards the neighbour on the side where the surface goes on, and not over an edge. */
    const along = (way: Node<'vec2'>) => {
      const ahead = placeAt(here.add(way)).sub(place).toVar(), behind = place.sub(placeAt(here.sub(way))).toVar();
      return ahead.z.abs().lessThan(behind.z.abs()).select(ahead, behind);
    };
    const normal = normalize(cross(along(vec2(step.x, 0)), along(vec2(0, step.y)))).toVar();
    const pixel = screenCoordinate.xy.floor().mod(TILE), turn = pixel.x.add(pixel.y.mul(TILE)).mul(5).mod(TILE * TILE).add(0.5).div(TILE * TILE).toVar(), start = pixel.x.mul(3).add(pixel.y).mod(TILE).add(0.5).div(TILE).toVar();
    /** How far the shade reaches in the picture, as a share of its height. */
    const reach = min(radius.div(metres.mul(eye.slope.y).mul(2)), WIDEST).toVar();

    let open: Node<'float'> = float(0);
    for (let direction = 0; direction < DIRECTIONS; direction++) {
      const angle = turn.add(direction).mul(Math.PI / DIRECTIONS).toVar(), way = vec2(cos(angle), sin(angle)).toVar();
      // The slice through the eye, the place and this direction. Everything below happens in it.
      const sideways = vec3(way, 0), inSlice = sideways.sub(towardsEye.mul(dot(sideways, towardsEye))).toVar(), axis = normalize(cross(inSlice, towardsEye)).toVar();
      const flat = normal.sub(axis.mul(dot(normal, axis))).toVar(), long = max(length(flat), 1e-4).toVar();
      const lean = acos(dot(flat, towardsEye).div(long).clamp(-1, 1)).mul(dot(inSlice, flat).sign()).toVar();

      for (const side of [-1, 1]) {
        const lowest = cos(lean.add(side * Math.PI / 2)).toVar(), highest = lowest.toVar();
        for (let i = 0; i < STEPS; i++) {
          const far = start.add(i).div(STEPS), away = way.mul(far.mul(far).mul(reach).mul(side)).div(vec2(aspect, 1)), there = here.add(away.add(step.mul(way).mul(side)));
          const towards = placeAt(there).sub(place).toVar(), apart = max(length(towards), 1e-4).toVar(), fade = apart.div(radius).oneMinus().div(FADE).clamp(0, 1);
          highest.assign(max(highest, mix(lowest, dot(towards, towardsEye).div(apart), fade)));
        }
        const horizon = acos(highest.clamp(-1, 1)).mul(side).toVar();
        open = open.add(long.mul(cos(lean).add(horizon.mul(2).mul(sin(lean))).sub(cos(horizon.mul(2).sub(lean)))).div(4));
      }
    }
    // What is too small to see gets no shade, instead of noise.
    const seen = reach.div(step.y).sub(1).clamp(0, 1);
    return vec4(mix(1, open.div(DIRECTIONS).clamp(0, 1), seen), metres, 0, 1);
  });

  /** Brings the tiles together, but only where the surface goes on. */
  const calm = Fn(() => {
    const here = texture(raw.texture, uv()), metres = here.g.toVar();
    let sum: Node<'float'> = float(0), total: Node<'float'> = float(0);
    for (let x = 0; x < TILE; x++) for (let y = 0; y < TILE; y++) {
      const there = texture(raw.texture, uv().add(step.mul(vec2(x - TILE / 2, y - TILE / 2)))).toVar(), share = there.g.sub(metres).abs().div(radius.mul(0.5)).oneMinus().clamp(0.001, 1).toVar();
      sum = sum.add(there.r.mul(share));
      total = total.add(share);
    }
    return vec4(sum.div(total), metres, 0, 1);
  });

  const first = createPass(renderer, look()), second = createPass(renderer, calm());

  return {
    /** From 0, closed in, to 1, open. Made from the four nearest pixels, of which those at another distance count little. */
    openAt(place: Node<'vec2'>, metres: Node<'float'>): Node<'float'> {
      const corner = place.div(step).sub(0.5).floor().add(0.5).mul(step).toVar(), rest = place.sub(corner).div(step).toVar();
      let sum: Node<'float'> = float(0), total: Node<'float'> = float(0);
      for (const x of [0, 1]) for (const y of [0, 1]) {
        const there = texture(smooth.texture, corner.add(step.mul(vec2(x, y)))).toVar();
        const near = mix(rest.x.oneMinus(), rest.x, x).mul(mix(rest.y.oneMinus(), rest.y, y)), share = near.add(0.01).div(there.g.sub(metres).abs().div(metres).mul(100).add(0.1)).toVar();
        sum = sum.add(there.r.mul(share));
        total = total.add(share);
      }
      return sum.div(total).pow(DARKER);
    },

    /** The same without respect for edges, in a quarter of the time. For what gets blurred anyway. */
    roughlyOpenAt: (place: Node<'vec2'>): Node<'float'> => texture(smooth.texture, place).r.pow(DARKER),

    draw({ width, height }: Size, { radius: metres }: Occlusion) {
      const wide = Math.ceil(width / 2), high = Math.ceil(height / 2);
      radius.value = metres * WIDER;
      aspect.value = width / height;
      step.value.set(1 / wide, 1 / high);
      pixel.value.set(1 / width, 1 / height);
      raw.setSize(wide, high);
      smooth.setSize(wide, high);
      first.draw(raw);
      second.draw(smooth);
    },

    dispose() { for (const one of [raw, smooth, first, second]) one.dispose(); },
  };
}
