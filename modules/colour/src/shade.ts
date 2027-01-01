import type { ColourOf } from './contract.ts';
import { see, show } from './seen.ts';

const DEGREES = 180 / Math.PI;

/** The hue this part of the way to another, by the short way around. Opposite hues do not pull at all, so nothing jumps. */
function lean(hue: number, goal: number, share: number): number {
  const from = hue / DEGREES, to = goal / DEGREES;
  return Math.atan2((1 - share) * Math.sin(from) + share * Math.sin(to), (1 - share) * Math.cos(from) + share * Math.cos(to)) * DEGREES;
}

/**
 * A darker shade is the same paint with less light, so its strength falls along with its lightness.
 * A lighter one grows stronger in the same way, until white takes over.
 */
export const colourOf: ColourOf = (colour, { paints, leaning }) => {
  if (typeof colour === 'string') return colour;
  const { of, lighter } = colour, paint = paints[of];
  if (lighter === 0) return paint;
  const { lightness, strength, hue } = see(paint), goal = lighter < 0 ? 0 : 1, far = Math.min(1, Math.abs(lighter));
  const shade = lightness + (goal - lightness) * far, left = lighter < 0 ? 1 : 1 - far ** 3;
  return show({ lightness: shade, strength: strength * shade / Math.max(lightness, 1e-3) * left, hue: lean(hue, see(lighter < 0 ? leaning.dark : leaning.light).hue, leaning.strength * far) });
};
