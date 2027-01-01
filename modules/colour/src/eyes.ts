import type { DifferenceOf, Eye, FilterFor, Rgb, SeenBy } from './contract.ts';
import { lightOf, multiply, write, type Matrix } from './light.ts';

const SAME: Matrix = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const GREY: Matrix = Object.freeze([0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]);
/** By Viénot, Brettel and Mollon, 1999, for light on today's screens. These and the next come from libDaltonLens, which is in the public domain. */
const NO_RED: Matrix = Object.freeze([0.11238, 0.88762, 0, 0.11238, 0.88762, 0, 0.00401, -0.00401, 1]);
const NO_GREEN: Matrix = Object.freeze([0.29275, 0.70725, 0, 0.29275, 0.70725, 0, -0.02234, 0.02234, 1]);
/** By Brettel, Viénot and Mollon, 1997. Without blue, colours on one side of a plane change in another way than those on the other. */
const SIDE: Rgb = Object.freeze([0.03901, -0.02788, -0.01113] as const);
const NO_BLUE_ONE: Matrix = Object.freeze([1.01277, 0.13548, -0.14826, -0.01243, 0.86812, 0.14431, 0.07589, 0.805, 0.11911]);
const NO_BLUE_OTHER: Matrix = Object.freeze([0.93678, 0.18979, -0.12657, 0.06154, 0.81526, 0.1232, -0.37562, 1.12767, 0.24796]);

/** From light to how CIELAB measures it, with daylight as white. */
const TO_XYZ: Matrix = Object.freeze([0.4339499, 0.3762098, 0.1898403, 0.2126729, 0.7151522, 0.0721749, 0.0177566, 0.1094680, 0.8727754]);

export const filterFor: FilterFor = (eye) => {
  switch (eye) {
    case 'everyone': return SAME;
    case 'without red': return NO_RED;
    case 'without green': return NO_GREEN;
    case 'in grey': return GREY;
    case 'without blue': return undefined;
  }
};

const clip = (value: number) => Math.min(1, Math.max(0, value));

/** The light that this eye takes it for. */
export function lightFor(eye: Eye, light: Rgb): Rgb {
  const [x, y, z] = light, [a, b, c] = SIDE, [r, g, blue] = multiply(filterFor(eye) ?? (a * x + b * y + c * z >= 0 ? NO_BLUE_ONE : NO_BLUE_OTHER), light);
  return [clip(r), clip(g), clip(blue)];
}

export const seenBy: SeenBy = (colour, eye) => eye === 'everyone' ? colour : write(lightFor(eye, lightOf(colour)));

const bend = (share: number) => share > 216 / 24389 ? Math.cbrt(share) : (24389 / 27 * share + 16) / 116;

/** Where CIELAB puts this light. */
export function placeOf(light: Rgb): Rgb {
  const [x, y, z] = multiply(TO_XYZ, light), middle = bend(y);
  return [116 * middle - 16, 500 * (bend(x) - middle), 200 * (middle - bend(z))];
}

/** Lightness plus colour, which fits large differences better than the usual formulas do. HyAB, by Abasi, Amani Tehran and Fairchild, 2019. */
export const apart = (one: Rgb, other: Rgb) => Math.abs(one[0] - other[0]) + Math.hypot(one[1] - other[1], one[2] - other[2]);

export const differenceOf: DifferenceOf = (one, other, eye) => apart(placeOf(lightFor(eye, lightOf(one))), placeOf(lightFor(eye, lightOf(other))));
