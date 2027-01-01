import type { Rgb, See, Show, StrongestAt } from './contract.ts';
import { lightOf, multiply, write, type Matrix } from './light.ts';

/** Oklab by Björn Ottosson: from light to the three kinds of cone in an eye, and from their cube roots to lightness, red against green, and yellow against blue. */
const TO_CONES: Matrix = Object.freeze([0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005]);
const TO_LAB: Matrix = Object.freeze([0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099, 0.0259040371, 0.7827717662, -0.808675766]);
const FROM_LAB: Matrix = Object.freeze([1, 0.3963377774, 0.2158037573, 1, -0.1055613458, -0.0638541728, 1, -0.0894841775, -1.291485548]);
const FROM_CONES: Matrix = Object.freeze([4.0767416621, -3.3077115913, 0.2309699292, -1.2684380046, 2.6097574011, -0.3413193965, -0.0041960863, -0.7034186147, 1.707614701]);

/** Oklab does not know what white is, so its dark colours count as too light. This curve, also his, corrects that. */
const K1 = 0.206;
const K2 = 0.03;
/** (1 + K1) / (1 + K2), so that white stays 1. */
const K3 = 1.206 / 1.03;
const fromOk = (l: number) => (K3 * l - K1 + Math.sqrt((K3 * l - K1) ** 2 + 4 * K2 * K3 * l)) / 2;
const toOk = (lightness: number) => (lightness * lightness + K1 * lightness) / (K3 * (lightness + K2));

const DEGREES = 180 / Math.PI;
/** Halvings of the search for the strongest colour. After these, a step is too small to see. */
const HALVINGS = 16;
/** Further from grey than any colour of a screen. */
const TOO_STRONG = 0.4;
/** How far outside a screen's range still counts as inside, because of rounding. */
const MARGIN = 1e-6;

/** Lightness, red against green, and yellow against blue. Distances between these match what we see. */
export function labOf(light: Rgb): Rgb {
  const [l, m, s] = multiply(TO_CONES, light), [ok, a, b] = multiply(TO_LAB, [Math.cbrt(l), Math.cbrt(m), Math.cbrt(s)]);
  return [fromOk(ok), a, b];
}

export function lightFrom([lightness, a, b]: Rgb): Rgb {
  const [l, m, s] = multiply(FROM_LAB, [toOk(lightness), a, b]);
  return multiply(FROM_CONES, [l * l * l, m * m * m, s * s * s]);
}

const onScreen = (light: Rgb) => light.every((part) => part >= -MARGIN && part <= 1 + MARGIN);

const lightAt = (lightness: number, strength: number, hue: number) => lightFrom([lightness, strength * Math.cos(hue / DEGREES), strength * Math.sin(hue / DEGREES)]);

export const see: See = (colour) => {
  const [lightness, a, b] = labOf(lightOf(colour));
  return { lightness, strength: Math.hypot(a, b), hue: (Math.atan2(b, a) * DEGREES + 360) % 360 };
};

export const strongestAt: StrongestAt = (lightness, hue) => {
  let fits = 0, tooMuch = TOO_STRONG;
  for (let i = 0; i < HALVINGS; i++) {
    const middle = (fits + tooMuch) / 2;
    if (onScreen(lightAt(lightness, middle, hue))) fits = middle; else tooMuch = middle;
  }
  return fits;
};

export const show: Show = ({ lightness, strength, hue }) => {
  const inside = Math.min(1, Math.max(0, lightness)), light = lightAt(inside, strength, hue);
  return write(onScreen(light) ? light : lightAt(inside, Math.min(strength, strongestAt(inside, hue)), hue));
};
