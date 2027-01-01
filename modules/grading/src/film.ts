import { MIDDLE, mix, multiply, type Change, type Matrix, type Mixing, type Working } from './light.ts';

/** How a film turns light into colours. Our numbers are fitted to what Blender shows, and a test compares them. */
export interface Film {
  /** From our red, green and blue to the ones that the film works with. */
  readonly wide: Matrix;
  /** Mixes a little of every colour into the others first, so that strong light becomes white and not a flat red, green or blue. */
  readonly inset: Mixing;
  /** Mixes them back afterwards, into our red, green and blue. */
  readonly outset: Mixing;
  /** Where middle grey ends up, and how steep the curve is there. */
  readonly grey: number;
  readonly slope: number;
  /** How suddenly the curve bends towards black and towards white. */
  readonly toe: number;
  readonly shoulder: number;
  /** The curve gives light to one over this power. */
  readonly power: number;
  /** How much of the hue from before the curve comes back, from 0 to 1. */
  readonly hue: number;
  /** Darkens strong reds by up to this share first. */
  readonly reds: number;
  /** Lifts colours that no screen can show until one can. Otherwise they are cut off. */
  readonly lifts: boolean;
}

/** A film sees from ten stops below middle grey to six and a half above. */
const DARKEST = 10;
const FILM_STOPS = 16.5;
const PIVOT = DARKEST / FILM_STOPS;
/** Steps in which the curve of a film is worked out beforehand. */
const CURVE_STEPS = 2048;
/** Degrees away from red in which a colour still counts as red. */
const REDS_REACH = 67.5;

/** An S through the pivot, which bends to 0 at the darkest light and to 1 at the brightest. */
function sCurveOf({ grey, slope, toe, shoulder }: Film): (x: number) => number {
  const reach = (from: number, to: number, bend: number) => ((slope * from) ** -bend * ((slope * from / to) ** bend - 1)) ** (-1 / bend);
  const down = reach(PIVOT, grey, toe), up = reach(1 - PIVOT, 1 - grey, shoulder);
  const bent = (far: number, bend: number) => far / (1 + far ** bend) ** (1 / bend);
  return (x) => x < PIVOT ? grey - down * bent(slope * (PIVOT - x) / down, toe) : grey + up * bent(slope * (x - PIVOT) / up, shoulder);
}

/** Where a colour lies on the circle from red by green and blue back to red, from 0 to 6. */
function hueOf(r: number, g: number, b: number): number {
  const most = Math.max(r, g, b), range = most - Math.min(r, g, b);
  if (range < 1e-9) return 0;
  return most === r ? (6 + (g - b) / range) % 6 : most === g ? 2 + (b - r) / range : 4 + (r - g) / range;
}

/** Turns a colour part of the way towards a hue. Its strongest and weakest parts stay as strong. */
function turn(colour: Working, goal: number, share: number): void {
  const [r, g, b] = colour, most = Math.max(r, g, b), range = most - Math.min(r, g, b), from = hueOf(r, g, b);
  const hue = (from + ((goal - from + 9) % 6 - 3) * share + 6) % 6;
  for (let i = 0; i < 3; i++) {
    const place = (5 - 2 * i + hue) % 6;
    colour[i] = most - range * Math.min(1, Math.max(0, Math.min(place, 4 - place)));
  }
}

/** Strong reds glow too much on a screen, so ACES darkens them. */
function pressReds(colour: Working, share: number): void {
  const [r, g, b] = colour, most = Math.max(r, g, b), strong = (most - Math.min(r, g, b)) / Math.max(most, 0.01);
  const away = Math.abs(Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b)) * 180 / Math.PI / REDS_REACH * 2;
  const red = away < 1 ? 1 - 1.5 * away ** 2 + 0.75 * away ** 3 : away < 2 ? (2 - away) ** 3 / 4 : 0;
  colour[0] = r + red * strong * (0.03 - r) * share;
}

/** How bright AgX counts a colour. One that is partly negative counts by what it lacks to grey, too. */
function weightOf(r: number, g: number, b: number): number {
  const bright = 0.26582 * r + 0.59847 * g + 0.13571 * b, lacking = 2 * bright - Math.min(r, g, b), share = Math.min(1, Math.max(bright, 0) ** 0.08);
  return lacking + (bright - lacking) * share;
}

/** Adds grey until nothing is negative, and then darkens the colour to what it was. */
function lift(colour: Working): void {
  const [r, g, b] = colour, least = Math.min(r, g, b);
  if (least >= 0) return;
  const before = weightOf(r, g, b), after = weightOf(r - least, g - least, b - least), share = after > before ? Math.max(before, 0) / after : 1;
  for (let i = 0; i < 3; i++) colour[i] = (colour[i] - least) * share;
}

/** Turns light in the scene into light from the screen, which has a limit. */
export function develop(film: Film): Change {
  const { wide, power, hue, reds, lifts } = film, inset = mix(film.inset), outset = mix(film.outset), curve = sCurveOf(film);
  const table = Float64Array.from({ length: CURVE_STEPS + 2 }, (_, i) => Math.max(0, curve(Math.min(1, i / CURVE_STEPS))) ** power);
  return (colour) => {
    multiply(wide, colour);
    if (reds) pressReds(colour, reds);
    if (lifts) lift(colour);
    multiply(inset, colour);
    const before = hue && hueOf(colour[0], colour[1], colour[2]);
    for (let i = 0; i < 3; i++) {
      const place = Math.min(1, Math.max(0, (Math.log2(Math.max(colour[i], 1e-10) / MIDDLE) + DARKEST) / FILM_STOPS)) * CURVE_STEPS, low = Math.floor(place);
      colour[i] = table[low] + (table[low + 1] - table[low]) * (place - low);
    }
    if (hue) turn(colour, before, hue);
    multiply(outset, colour);
    if (lifts) lift(colour);
    for (let i = 0; i < 3; i++) colour[i] = Math.min(1, Math.max(0, colour[i]));
  };
}
