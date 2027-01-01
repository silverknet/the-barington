import type { Part, Rgb, SortPicture } from './contract.ts';
import { lightOf, write } from './light.ts';
import { labOf, lightFrom } from './seen.ts';

/** Looks at this many pixels at most, evenly spread. */
const LOOKS = 40_000;
/** Similar colours share a box, with this many boxes for each of red, green and blue. */
const BOXES = 16;
/** Colours closer than this to one that was chosen count less, and fully only when they are much further. */
const ALIKE = 0.12;
/** Two parts closer than this are one. */
const ONE = 0.05;
/** Colour counts more than lightness, because shadows are not colours of their own. */
const COLOUR_COUNTS = 2;
const ROUNDS = 8;
/** What is more see-through than this is not part of the picture. */
const SEEN = 128;
/** A colour with fewer pixels than this share is noise. */
const NOISE = 0.002;

const gap = (one: Rgb, other: Rgb) => (one[0] - other[0]) ** 2 + COLOUR_COUNTS * COLOUR_COUNTS * ((one[1] - other[1]) ** 2 + (one[2] - other[2]) ** 2);

interface Box {
  readonly place: Rgb;
  readonly pixels: number;
}

/** The colours that occur, in boxes with the mean of what is in them. */
function boxesOf(pixels: ArrayLike<number>): readonly Box[] {
  const sums = new Float64Array(BOXES ** 3 * 4), step = Math.max(1, Math.floor(pixels.length / 4 / LOOKS)) * 4;
  for (let i = 0; i < pixels.length; i += step) {
    if (pixels[i + 3] < SEEN) continue;
    const box = ((pixels[i] >> 4) * BOXES * BOXES + (pixels[i + 1] >> 4) * BOXES + (pixels[i + 2] >> 4)) * 4;
    for (let part = 0; part < 3; part++) sums[box + part] += pixels[i + part];
    sums[box + 3]++;
  }
  const boxes: Box[] = [];
  for (let i = 0; i < sums.length; i += 4) {
    const count = sums[i + 3];
    if (!count) continue;
    const colour = `#${[0, 1, 2].map((part) => Math.round(sums[i + part] / count).toString(16).padStart(2, '0')).join('')}`;
    boxes.push({ place: labOf(lightOf(colour)), pixels: count });
  }
  return boxes;
}

/** Takes the most common colour, then the most common one that is unlike it, and so on. So a small red cloak is found next to a large field. After Chang and others, 2015. */
function firstPlaces(boxes: readonly Box[], count: number): Rgb[] {
  const weights = boxes.map(({ pixels }) => pixels), places: Rgb[] = [];
  while (places.length < count) {
    const best = weights.reduce((most, weight, i) => weight > weights[most] ? i : most, 0), { place } = boxes[best];
    if (weights[best] <= 0) break;
    places.push(place);
    for (const [i, box] of boxes.entries()) weights[i] *= 1 - Math.exp(-gap(box.place, place) / (ALIKE * ALIKE));
  }
  return places;
}

const nearestTo = (place: Rgb, places: readonly Rgb[]) => places.reduce((best, one, i) => gap(one, place) < gap(places[best], place) ? i : best, 0);

export const sortPicture: SortPicture = (pixels, count) => {
  const boxes = boxesOf(pixels), all = boxes.reduce((sum, box) => sum + box.pixels, 0);
  if (!all) return [];
  let places = firstPlaces(boxes, count), parts: Part[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const sums = places.map(() => [0, 0, 0, 0]);
    for (const { place, pixels: weight } of boxes) {
      const sum = sums[nearestTo(place, places)];
      for (let i = 0; i < 3; i++) sum[i] += place[i] * weight;
      sum[3] += weight;
    }
    const means = sums.filter((sum) => sum[3] > all * NOISE).map(([l, a, b, weight]) => ({ place: [l / weight, a / weight, b / weight] as const, weight }));
    const kept = means.filter(({ place }, i) => means.every((other, j) => j >= i || gap(place, other.place) > ONE * ONE));
    parts = kept.map(({ place, weight }) => ({ colour: write(lightFrom(place)), share: weight / all }));
    places = kept.map(({ place }) => place);
  }
  return parts.sort((one, other) => other.share - one.share);
};
