import { Color, DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { drawPattern } from '@barington/patterns';
import type { Palette } from '@barington/style';

/** Metres before the meadow repeats, and points along each side of its map. */
export const PERIOD = 512;
const POINTS = 256;
/** Bare earth, half covered by grass. */
const EARTH = '#8a7444';

/** From 0 below `low` to 1 above `high`, without a sudden bend. */
const between = (low: number, high: number, value: number) => {
  const share = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return share * share * (3 - 2 * share);
};

export type MeadowMap = ReturnType<typeof createMap>;

/** What the meadow looks like where: the colour of the ground, and how much grass stands on it. */
export function createMap(palette: Palette) {
  const { values } = drawPattern({ kind: 'soil', size: POINTS });
  const soil = (x: number, y: number) => values[(y & (POINTS - 1)) * POINTS + (x & (POINTS - 1))];
  const toned = (hue: number, strength: number, light: number) => new Color(palette.ground).offsetHSL(hue, strength, light);
  const lush = toned(0.015, 0.03, -0.045), sunny = toned(-0.015, 0.04, 0.03), dry = toned(-0.045, 0.03, 0.07), earth = new Color(EARTH);
  const facts = new Float32Array(POINTS * POINTS * 4), colour = new Color();
  for (let y = 0; y < POINTS; y++) for (let x = 0; x < POINTS; x++) {
    // One picture at three sizes, in whole multiples so that the map fits onto itself, and turned so that they do not line up.
    const fields = soil(x * 2, y * 2), patches = soil(y * 5 + 90, -x * 5), spots = soil(x * 11 + 40, y * 11 + 7);
    const worn = between(0.63, 0.76, patches * 0.5 + spots * 0.5);
    colour.copy(lush).lerp(sunny, between(0.32, 0.68, fields * 0.5 + patches * 0.3 + spots * 0.2)).lerp(dry, between(0.55, 0.75, fields) * 0.6).lerp(earth, worn * 0.7);
    const grass = (1 - worn) * (0.5 + 0.5 * between(0.35, 0.65, spots * 0.5 + patches * 0.5));
    facts.set([colour.r, colour.g, colour.b, grass], (y * POINTS + x) * 4);
  }
  // Square roots, because dark colours need the finer steps.
  const picture = new DataTexture(Uint8Array.from(facts, (value) => Math.round(Math.sqrt(value) * 255)), POINTS, POINTS, RGBAFormat);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = picture.minFilter = LinearFilter;
  picture.needsUpdate = true;
  const pointAt = (metres: number) => Math.floor((metres / PERIOD) * POINTS) & (POINTS - 1);

  return {
    /** The map for the graphics card: colour, and grass in alpha, all as square roots. */
    picture,
    /** Writes the colour of the ground at a place into `into`. */
    colourAt(x: number, z: number, into: Color): Color {
      const at = (pointAt(z) * POINTS + pointAt(x)) * 4;
      return into.setRGB(facts[at], facts[at + 1], facts[at + 2]);
    },
  };
}
