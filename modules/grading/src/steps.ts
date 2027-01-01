import { GREY, invert, MIDDLE, multiply, STOPS, type Change, type Matrix, type Working } from './light.ts';

/** Blender keeps AgX as a table with this many steps in each direction, and mixes what lies between them. */
const STEPS = 57;
/** The numbers in that table are light to one over this power. */
const POWER = 2.4;
/** From our red, green and blue to the ones of the table, which are the E-Gamut of FilmLight. */
const TO_TABLE: Matrix = Object.freeze([0.5593711, 0.3047833, 0.1358456, 0.0762207, 0.7879718, 0.1358075, 0.0655267, 0.1645468, 0.7699265]);

/** Does the same change, but only at the steps of Blender's table. In between it mixes the nearest four, so that both show the same. */
export function inSteps(change: Change): Change {
  const fromTable = invert(TO_TABLE), values = new Float32Array(STEPS ** 3 * 3), known = new Uint8Array(STEPS ** 3);
  const step: Working = new Float64Array(3), low = new Uint8Array(3), rest = new Float64Array(3);

  /** Where the values of a step begin. They are worked out when they are first needed. */
  const find = (index: number) => {
    if (!known[index]) {
      known[index] = 1;
      for (let i = 0; i < 3; i++) step[i] = MIDDLE * 2 ** ((Math.floor(index / STEPS ** i) % STEPS / (STEPS - 1) - GREY) * STOPS);
      multiply(fromTable, step);
      change(step);
      for (let i = 0; i < 3; i++) values[index * 3 + i] = step[i] ** (1 / POWER);
    }
    return index * 3;
  };

  return (colour) => {
    multiply(TO_TABLE, colour);
    for (let i = 0; i < 3; i++) {
      const place = Math.min(1, Math.max(0, Math.log2(Math.max(colour[i], 1e-10) / MIDDLE) / STOPS + GREY)) * (STEPS - 1);
      low[i] = Math.min(STEPS - 2, Math.floor(place));
      rest[i] = place - low[i];
    }
    // From the lowest corner to the highest, always along the direction in which most is left.
    const [r, g, b] = rest, first = r >= g && r >= b ? 0 : g >= b ? 1 : 2, last = first === 0 ? (g < b ? 1 : 2) : first === 1 ? (r < b ? 0 : 2) : r < g ? 0 : 1;
    const corner = low[0] + STEPS * (low[1] + STEPS * low[2]), next = corner + STEPS ** first, opposite = corner + 1 + STEPS + STEPS * STEPS;
    const one = find(corner), two = find(next), three = find(opposite - STEPS ** last), four = find(opposite), most = rest[first], middle = rest[3 - first - last], least = rest[last];
    for (let i = 0; i < 3; i++) colour[i] = (values[one + i] * (1 - most) + values[two + i] * (most - middle) + values[three + i] * (middle - least) + values[four + i] * least) ** POWER;
  };
}
