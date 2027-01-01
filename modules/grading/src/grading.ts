import { lightOf } from '@barington/colour';
import type { Colours, CurvePoint } from '@barington/style';
import type { BakeTable, Grade } from './contract.ts';
import { balanceOf } from './balance.ts';
import { curveAt } from './curve.ts';
import { brightnessOf, MIDDLE, multiply, type Change, type Working } from './light.ts';
import { lookOf } from './looks.ts';
import { viewOf } from './views.ts';

/** How bright something looks, from 0 to 1, where shadows end and where lights begin. */
const DARK = 0.12;
const LIGHT = 0.45;
/** Steps of a table grow with this light, so that they are even in the dark and count stops where it is bright. */
const SOFT = 0.01;
/** The light of the last step, in stops from middle grey. */
const BRIGHTEST = 6.5;

/** What a tint adds to light of brightness one. It makes nothing lighter or darker, so a grey tint adds nothing. */
function shiftOf(tint: string, strength: number): readonly number[] {
  const light = lightOf(tint), bright = Math.max(brightnessOf(...light), 1e-4);
  return light.map((value) => (value / bright - 1) * strength);
}

/** Adds light to one part of a colour. What loses light fades, and never stops hard at zero. */
const add = (now: number, more: number) => more > 0 ? now + more : now * now / (now - more);

function restore(colour: Working, bright: number): void {
  const back = bright / brightnessOf(colour[0], colour[1], colour[2]);
  for (let i = 0; i < 3; i++) colour[i] *= back;
}

/** Adds light, because grass has almost no blue, and a multiple of nothing is nothing. Everything stays as bright as before. */
function tintBy({ shadows, lights, strength }: Colours): Change {
  const dark = shiftOf(shadows, strength), pale = shiftOf(lights, strength);
  return (colour) => {
    const bright = brightnessOf(colour[0], colour[1], colour[2]), t = Math.min(1, Math.max(0, (Math.sqrt(Math.max(bright, 0)) - DARK) / (LIGHT - DARK))), share = t * t * (3 - 2 * t);
    if (bright <= 0) return;
    for (let i = 0; i < 3; i++) colour[i] = add(Math.max(colour[i], 1e-9), (dark[i] + (pale[i] - dark[i]) * share) * bright);
    restore(colour, bright);
  };
}

function enliven(vividness: number): Change {
  return (colour) => {
    const bright = brightnessOf(colour[0], colour[1], colour[2]);
    if (bright <= 0) return;
    for (let i = 0; i < 3; i++) {
      const more = (colour[i] - bright) * (vividness - 1);
      colour[i] = vividness > 1 ? add(Math.max(colour[i], 1e-9), more) : colour[i] + more;
    }
    restore(colour, bright);
  };
}

/** Steps in which a curve is worked out beforehand. */
const CURVE_STEPS = 1024;

function bendBy({ all, red, green, blue }: Colours['curves']): Change {
  /** Both curves, one after the other, for every step of brightness. */
  const tables = [red, green, blue].map((own: readonly CurvePoint[]) => Float64Array.from({ length: CURVE_STEPS + 1 }, (_, i) => curveAt(own, curveAt(all, i / CURVE_STEPS))));
  return (colour) => {
    for (let i = 0; i < 3; i++) {
      const place = Math.min(1, Math.max(0, colour[i])) * CURVE_STEPS, low = Math.min(CURVE_STEPS - 1, Math.floor(place)), table = tables[i];
      colour[i] = table[low] + (table[low + 1] - table[low]) * (place - low);
    }
  };
}

/** Everything that these colours do, in order. What would change nothing is left out. */
function changesOf(colours: Colours): readonly Change[] {
  const { exposure, temperature, tint, strength, vividness, look, view, gamma, curves } = colours;
  const bright = 2 ** exposure, balance = balanceOf(temperature, tint).map((value) => value * bright);
  const changes: Change[] = [(colour) => multiply(balance, colour)];
  if (strength) changes.push(tintBy(colours));
  if (vividness !== 1) changes.push(enliven(vividness));
  if (look !== 'none') changes.push(lookOf(look));
  changes.push(viewOf(view));
  if (gamma !== 1) changes.push((colour) => { for (let i = 0; i < 3; i++) colour[i] = Math.max(0, colour[i]) ** (1 / gamma); });
  if (Object.values(curves).some((points) => points.length)) changes.push(bendBy(curves));
  return changes;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export const grade: Grade = (colours, light) => {
  const colour = Float64Array.from(light);
  for (const change of changesOf(colours)) change(colour);
  return [clamp(colour[0]), clamp(colour[1]), clamp(colour[2])];
};

export const bakeTable: BakeTable = (colours, size) => {
  const stops = Math.log2(MIDDLE * 2 ** BRIGHTEST / SOFT + 1), changes = changesOf(colours);
  const values = new Float32Array(size ** 3 * 4).fill(1), colour = new Float64Array(3);
  const light = Float64Array.from({ length: size }, (_, i) => SOFT * (2 ** (stops * i / (size - 1)) - 1));
  for (let i = 0; i < size ** 3; i++) {
    colour[0] = light[i % size];
    colour[1] = light[Math.floor(i / size) % size];
    colour[2] = light[Math.floor(i / size / size)];
    for (const change of changes) change(colour);
    for (let part = 0; part < 3; part++) values[i * 4 + part] = colour[part];
  }
  return { size, soft: SOFT, stops, values };
};
