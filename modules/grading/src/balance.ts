import { brightnessOf, combine, invert, multiply, type Matrix } from './light.ts';

/** From our red, green and blue to the numbers that light is measured in, and from there to what the three kinds of cone in an eye see, by Bradford. */
const TO_XYZ: Matrix = Object.freeze([0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041]);
const XYZ_TO_CONES: Matrix = Object.freeze([0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296]);
/** Daylight, which our colours are made for. */
const NEUTRAL = 6500;
/** How far a tint of 100 goes from the colours that glowing things have. */
const FULL_TINT = 0.02;

/** Where the light of something that glows at this temperature lies in the chart of colours from 1960, by Krystek. */
function glowing(kelvin: number): readonly [number, number] {
  const t = kelvin;
  return [(0.860117757 + 1.54118254e-4 * t + 1.28641212e-7 * t * t) / (1 + 8.42420235e-4 * t + 7.08145163e-7 * t * t), (0.317398726 + 4.22806245e-5 * t + 4.20481691e-8 * t * t) / (1 - 2.89741816e-5 * t + 1.61456053e-7 * t * t)];
}

/** What the cones see of this light, for the same brightness. */
function conesOf(kelvin: number, tint: number): Float64Array {
  const [u, v] = glowing(kelvin), [nextU, nextV] = glowing(kelvin * 1.01), long = Math.hypot(nextU - u, nextV - v), away = tint / 100 * FULL_TINT;
  // Light that is greener than this needs more magenta to look white.
  const greenU = u + (nextV - v) / long * away, greenV = v - (nextU - u) / long * away;
  const x = 3 * greenU / (2 * greenU - 8 * greenV + 4), y = 2 * greenV / (2 * greenU - 8 * greenV + 4);
  const light = Float64Array.of(x / y, 1, (1 - x - y) / y);
  multiply(XYZ_TO_CONES, light);
  return light;
}

/** Makes this light white, and leaves brightness as it was. */
export function balanceOf(kelvin: number, tint: number): Matrix {
  const toCones = combine(XYZ_TO_CONES, TO_XYZ), wanted = conesOf(NEUTRAL, 0), seen = conesOf(kelvin, tint);
  const scale: Matrix = Object.freeze([wanted[0] / seen[0], 0, 0, 0, wanted[1] / seen[1], 0, 0, 0, wanted[2] / seen[2]]);
  const all = combine(invert(toCones), combine(scale, toCones)), white = Float64Array.of(1, 1, 1);
  multiply(all, white);
  const bright = brightnessOf(white[0], white[1], white[2]);
  return Object.freeze(all.map((value) => value / bright));
}
