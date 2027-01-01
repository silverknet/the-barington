import { Color, DoubleSide, Vector4 } from 'three';
import { attribute, cameraPosition, cross, float, instanceIndex, int, length, max, min, mix, normalize, positionGeometry, select, sin, smoothstep, sqrt, transformNormalToView, uniform, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import type { Effect } from '@barington/effects';

/** Metres per second that everything falls faster, every second. */
const GRAVITY = 9.81;
/** The smallest ones have this share of the size of the biggest. Most are small. */
const SMALLEST = 0.25;
/** How much longer something looks per metre per second, in the air and as a stain. */
const STREAK = 0.35;
const SMEAR = 0.12;
/** Metres between the ground and a stain. */
const ABOVE_GROUND = 0.015;
/** The shape fills this share of its square, so there is room for an uneven edge. */
const FILLS = 0.78;
const UNEVEN = 0.2;
/** Seconds in which a stain dries, and how much of its light is left then. */
const DRIES = 15;
const DRY = 0.45;
/** How much of the ground shows through a stain, and how wide its edge is that soaks away. */
const SEE_THROUGH = 0.1;
const SOAKS = 0.32;

/** One material for all effects. It works out where each particle is, and turns it into a stain when it lands. */
export function createLook(effects: readonly Effect[], capacity: number) {
  const time = uniform(0), newest = uniform(0);
  const shapes = uniformArray<'vec4'>(effects.map(({ size, seconds, stain, grows }) => new Vector4(size / 2, seconds, stain / 2, grows)), 'vec4');
  const colours = uniformArray<'vec4'>(effects.map(({ colour, glow }) => { const { r, g, b } = new Color(colour); return new Vector4(r, g, b, glow); }), 'vec4');
  const start = attribute<'vec4'>('start', 'vec4'), flight = attribute<'vec4'>('flight', 'vec4');
  const shape = shapes.element(int(flight.w)), paint = colours.element(int(flight.w)), own = flight.w.fract();

  const age = time.sub(start.w);
  const landsAfter = flight.y.add(sqrt(flight.y.mul(flight.y).add(start.y.mul(2 * GRAVITY)))).div(GRAVITY);
  const lying = age.sub(landsAfter), lies = lying.greaterThan(0), flying = min(age, landsAfter);
  const middle = start.xyz.add(flight.xyz.mul(flying)).sub(vec3(0, flying.mul(flying).mul(GRAVITY / 2), 0));
  const speed = flight.xyz.sub(vec3(0, flying.mul(GRAVITY), 0));

  // A hair's breadth keeps directions from being nothing at all.
  const tiny = vec3(1e-5, 0, 2e-5);
  const flat = vec3(flight.x, 0, flight.z).add(tiny);
  const along = normalize(select(lies, flat, speed.add(tiny)));
  const across = normalize(cross(along, select(lies, vec3(0, 1, 0), cameraPosition.sub(middle))).add(tiny));
  const longer = select(lies, length(flat).mul(SMEAR), length(speed).mul(STREAK)).add(1);

  const drop = shape.x, left = lying.div(shape.w).clamp(0, 1).oneMinus();
  const stain = select(shape.z.greaterThan(0), max(drop, shape.z.mul(left.mul(left).oneMinus())), float(0));
  const size = select(lies, stain, drop).mul(own.mul(own).mul(own).mul(1 - SMALLEST).add(SMALLEST)).div(FILLS);
  const corner = along.mul(positionGeometry.x.mul(longer)).add(across.mul(positionGeometry.y)).mul(size);

  // The oldest are about to be replaced, so they fade before that.
  const behind = newest.sub(float(instanceIndex)).add(capacity).mod(capacity).div(capacity);
  const fading = smoothstep(0.85, 0.98, behind).oneMinus().mul(select(lies, float(1 - SEE_THROUGH), smoothstep(0.5, 1, age.div(shape.y)).oneMinus()));
  const colour = varying(vec4(paint.rgb.mul(mix(1, DRY, smoothstep(0, DRIES, lying))), paint.a));
  /** The place in the square, how far it has faded, and whether it is a stain. */
  const inside = varying(vec4(positionGeometry.xy, fading, select(lies, float(1), float(0))));
  const bumps = varying(own.mul(40));

  const uneven = sin(inside.x.mul(2.6).add(bumps)).mul(sin(inside.y.mul(3.1).add(bumps.mul(1.7)))).mul(inside.w).mul(UNEVEN);
  const edge = length(inside.xy).add(uneven), soft = edge.fwidth().clamp(0.01, 0.3).max(inside.w.mul(SOAKS));

  const material = new MeshLambertNodeMaterial();
  material.side = DoubleSide;
  material.transparent = true;
  material.depthWrite = false;
  material.positionNode = middle.add(corner).add(vec3(0, ABOVE_GROUND, 0));
  // Lit like the ground, whichever way it is turned.
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  material.colorNode = colour.rgb.mul(colour.a.oneMinus());
  material.emissiveNode = colour.rgb.mul(colour.a);
  material.opacityNode = smoothstep(float(FILLS).sub(soft), FILLS, edge).oneMinus().mul(inside.z);
  return { material, time, newest };
}
