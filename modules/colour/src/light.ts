import type { ColourIn, LightOf, Rgb, ToScreen, Write } from './contract.ts';

/** Three rows of three, one after the other. */
export type Matrix = readonly number[];

export const multiply = (rows: Matrix, [x, y, z]: Rgb): Rgb => [
  rows[0] * x + rows[1] * y + rows[2] * z,
  rows[3] * x + rows[4] * y + rows[5] * z,
  rows[6] * x + rows[7] * y + rows[8] * z,
];

export const colourIn: ColourIn = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;

/** By the sRGB standard. */
export const toScreen: ToScreen = (light) => light <= 0.0031308 ? Math.max(light, 0) * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;

const toLight = (shown: number) => shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4;

export const lightOf: LightOf = (colour) => {
  const part = (i: number) => toLight(parseInt(colour.slice(i, i + 2), 16) / 255);
  return [part(1), part(3), part(5)];
};

export const write: Write = (light) => `#${light.map((part) => Math.round(Math.min(1, toScreen(part)) * 255).toString(16).padStart(2, '0')).join('')}`;
