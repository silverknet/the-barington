/** A colour that is changed in place, so that a whole table needs no memory of its own. Red, green and blue. */
export type Working = Float64Array;

export type Change = (colour: Working) => void;

/** Three rows of three, one after the other. */
export type Matrix = readonly number[];

/** The light that film people call middle grey, halfway to white for our eyes. */
export const MIDDLE = 0.18;
/** Brightness in stops, as AgX counts it: 0 is ten stops darker than middle grey, and 1 is this many brighter than that. */
export const STOPS = 25;
export const GREY = 10 / STOPS;

export const brightnessOf = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Reads its numbers one by one, because unpacking them all at once took five times as long. */
export function multiply(matrix: Matrix, colour: Working): void {
  const x = colour[0], y = colour[1], z = colour[2];
  for (let row = 0; row < 3; row++) colour[row] = matrix[row * 3] * x + matrix[row * 3 + 1] * y + matrix[row * 3 + 2] * z;
}

/** First `second`, then `first`, as one matrix. */
export function combine(first: Matrix, second: Matrix): Matrix {
  return Object.freeze(Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((sum, k) => sum + first[i - i % 3 + k] * second[k * 3 + i % 3], 0)));
}

/** How much red takes from green and blue, green from red and blue, and blue from red and green. Greys stay grey. */
export type Mixing = readonly number[];

export const mix = ([rg, rb, gr, gb, br, bg]: Mixing): Matrix => [1 - rg - rb, rg, rb, gr, 1 - gr - gb, gb, br, bg, 1 - br - bg];

export function invert([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  const size = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return Object.freeze([e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((value) => value / size));
}

/** From light to the numbers that a screen wants. */
export const toScreen = (light: number) => light <= 0.0031308 ? Math.max(light, 0) * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;

/** From a colour written as #rrggbb to light. */
export function lightOf(colour: string): readonly [number, number, number] {
  const part = (i: number) => {
    const shown = parseInt(colour.slice(i, i + 2), 16) / 255;
    return shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4;
  };
  return [part(1), part(3), part(5)];
}
