import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three';
import { attribute, cameraPosition, cameraWorldMatrix, cos, distance, float, mix, positionGeometry, sin, smoothstep, texture, time, transformNormalToView, varying, vec3, vec4 } from 'three/tsl';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { chance } from '@barington/chance';
import { PERIOD, type MeadowMap } from './map.ts';

const TUFTS = 14000;
const BLADES = 6;
/**
 * A tuft stands again every so many metres, and is only drawn where that is closest to the middle of the picture.
 * Every tuft has its own number. Those with a long way in between are bigger and are seen from further away, so the grass thins out bit by bit.
 */
const CLOSEST = 24;
const FURTHEST = 330;
const BIGGER = 0.3;
/** Metres high, how far blades lean outwards, and half the width of a blade. */
const TALL = 0.28;
const LEANS = 0.2;
const WIDE = 0.038;
/** How far up a blade is at its widest. */
const WIDEST = 0.45;
/** Metres that the wind moves the tips. */
const SWAYS = 0.07;
/** A camera that looks at the horizon has its grass this many metres ahead, and further when it is high up. */
const AHEAD = 20;
/** One number per use of chance. */
const ACROSS = 81;
const ALONG = 82;
const WAY = 83;
const OWN = 84;
const TURN = 85;
const HIGH = 86;
const LEAN = 87;

/** A few blades that lean outwards. Every blade is two flat halves, one lighter than the other. */
function createTuft() {
  const points: number[] = [], facts: number[] = [];
  for (let blade = 0; blade < BLADES; blade++) {
    const turn = ((blade + chance(blade, 0, TURN) * 0.7) / BLADES) * Math.PI * 2, x = Math.cos(turn), z = Math.sin(turn);
    const high = TALL * (0.6 + 0.4 * chance(blade, 0, HIGH)), lean = LEANS * (0.35 + 0.65 * chance(blade, 0, LEAN));
    const point = (out: number, up: number, side: number) => [x * out - z * side, up, z * out + x * side];
    const root = point(0, 0, 0), tip = point(lean, high, 0);
    for (const half of [0, 1]) for (const [px, py, pz] of [root, point(lean * WIDEST * 0.8, high * WIDEST, half ? WIDE : -WIDE), tip]) {
      points.push(px, py, pz);
      facts.push(py / TALL, half);
    }
  }
  return { points: Float32Array.from(points), facts: Float32Array.from(facts) };
}

/** Tufts of grass around the middle of the picture. The graphics card decides where they stand and how they bend. */
export function createGrass(map: MeadowMap) {
  const geometry = new InstancedBufferGeometry(), { points, facts } = createTuft(), tufts = new Float32Array(TUFTS * 4);
  for (let i = 0; i < TUFTS; i++) tufts.set([chance(i, 0, ACROSS), chance(i, 0, ALONG), CLOSEST * (FURTHEST / CLOSEST) ** chance(i, 0, WAY), chance(i, 0, OWN)], i * 4);
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  geometry.setAttribute('facts', new BufferAttribute(facts, 2));
  geometry.setAttribute('tuft', new InstancedBufferAttribute(tufts, 4));
  geometry.instanceCount = TUFTS;

  // Where the middle of the picture meets the ground.
  const looks = cameraWorldMatrix.mul(vec4(0, 0, -1, 0)).xyz, high = cameraPosition.y;
  const middle = cameraPosition.xz.add(looks.xz.mul(high.div(looks.y.negate().max(0.001)).min(high.mul(3).add(AHEAD))));
  const tuft = attribute<'vec4'>('tuft', 'vec4'), fact = attribute<'vec2'>('facts', 'vec2'), every = tuft.z, own = tuft.w, up = fact.x;
  const first = tuft.xy.mul(every), place = first.add(middle.sub(first).div(every).add(0.5).floor().mul(every));
  const here = texture(map.picture, place.div(PERIOD)).level(float(0)), ground = here.rgb.mul(here.rgb), lush = here.a.mul(here.a);

  // Numbers that have nothing to do with each other, all from the one that is its own.
  const needs = own.mul(7.13).fract(), shade = own.mul(3.7).fract(), turn = own.mul(97);
  const grows = smoothstep(-0.12, 0.12, lush.sub(needs));
  const inside = smoothstep(0.36, 0.5, distance(place, middle).div(every)).oneMinus();
  const closeBy = smoothstep(0.75, 1.15, distance(cameraPosition, vec3(place.x, 0, place.y)).div(every)).oneMinus();
  const size = every.div(CLOSEST).pow(BIGGER).mul(own.mul(0.6).add(0.7)).mul(grows).mul(inside).mul(closeBy);

  // Long waves that cross the field, and a little restlessness of its own.
  const wind = sin(time.mul(1.7).add(place.x.mul(0.21)).add(place.y.mul(0.13))).mul(0.5).add(sin(time.mul(3.1).add(own.mul(40))).mul(0.25));
  const point = positionGeometry.mul(size), sway = wind.mul(up).mul(up).mul(size).mul(SWAYS), c = cos(turn), s = sin(turn);

  const material = new MeshLambertNodeMaterial();
  material.side = DoubleSide;
  material.positionNode = vec3(place.x.add(point.x.mul(c)).sub(point.z.mul(s)).add(sway), point.y, place.y.add(point.x.mul(s)).add(point.z.mul(c)).add(sway.mul(0.4)));
  // Lit like the ground, whichever way a blade is turned. So the roots melt into it.
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  const tip = mix(ground.mul(1.45), vec3(0.62, 0.66, 0.16), 0.16);
  material.colorNode = varying(mix(ground.mul(0.82), tip, up).mul(fact.y.mul(0.22).add(0.86)).mul(shade.mul(0.2).add(0.9)));

  const grass = new Mesh(geometry, material);
  grass.frustumCulled = false;
  grass.receiveShadow = true;
  return grass;
}
