import type { Confusion, ConfusionsIn, Eye, Rgb, SetApart } from './contract.ts';
import { apart, lightFor, placeOf } from './eyes.ts';
import { lightOf } from './light.ts';
import { see, show } from './seen.ts';

/** The least difference. The closest pair of Okabe and Ito's colours, which were made for everybody, differs by 20, and by 12 without blue. */
const LEAST = 20;
const LEAST_WITHOUT_BLUE = 12;
export const leastFor = (eye: Eye) => eye === 'without blue' ? LEAST_WITHOUT_BLUE : LEAST;

const EYES = Object.freeze(['everyone', 'without red', 'without green', 'without blue'] as const);

/** What may change about a colour: lightness by these steps, hue by these degrees, and strength by these factors. */
const LIGHTNESS_STEP = 0.025;
const LIGHTNESS_STEPS = 12;
const TURNS: readonly number[] = Object.freeze([-24, -18, -12, -6, 0, 6, 12, 18, 24]);
const FACTORS: readonly number[] = Object.freeze([0.85, 1, 1.15, 1.3]);
/** No team becomes darker or lighter than this. */
const DARKEST = 0.15;
const LIGHTEST = 0.92;
/** Being told apart counts this much more than staying the same. */
const MATTERS = 10;
/** Rounds of choosing for one colour after the other. It usually settles after three. */
const ROUNDS = 12;

/** A colour of the screen as each of the eyes places it. */
type Views = readonly Rgb[];
const viewsOf = (colour: string): Views => EYES.map((eye) => placeOf(lightFor(eye, lightOf(colour))));

/** How much two colours lack to be told apart by everybody. */
function lackBetween(one: Views, other: Views): number {
  let most = 0;
  for (let i = 0; i < EYES.length; i++) most = Math.max(most, leastFor(EYES[i]) - apart(one[i], other[i]));
  return most;
}

export const confusionsIn: ConfusionsIn = ({ colours, on }) => {
  const views = [...colours, ...on].map(viewsOf), found: Confusion[] = [];
  for (let one = 0; one < colours.length; one++) for (let other = one + 1; other < views.length; other++) {
    const [worst] = EYES.map((eye, i) => ({ eye, difference: apart(views[one][i], views[other][i]) })).sort((a, b) => a.difference - leastFor(a.eye) - b.difference + leastFor(b.eye));
    if (worst && worst.difference < leastFor(worst.eye)) found.push({ one, other, ...worst });
  }
  return found.sort((a, b) => a.difference - b.difference);
};

interface Option {
  readonly colour: string;
  /** Of what the screen shows of it. */
  readonly views: Views;
  /** What speaks against it, whatever the other colours are. */
  readonly cost: number;
}

function optionsFor(colour: string, on: readonly Views[], shown: (colour: string) => string): readonly Option[] {
  const { lightness, strength, hue } = see(colour), own = viewsOf(shown(colour)), options: Option[] = [];
  const add = (one: string) => {
    const views = viewsOf(shown(one));
    options.push({ colour: one, views, cost: apart(views[0], own[0]) + on.reduce((sum, area) => sum + lackBetween(views, area) * MATTERS, 0) });
  };
  add(colour);
  for (let step = -LIGHTNESS_STEPS; step <= LIGHTNESS_STEPS; step++) for (const turn of TURNS) for (const factor of FACTORS)
    add(show({ lightness: Math.min(LIGHTEST, Math.max(DARKEST, lightness + step * LIGHTNESS_STEP)), strength: strength * factor, hue: hue + turn }));
  return options.sort((a, b) => a.cost - b.cost);
}

export const setApart: SetApart = ({ colours, on }, shown = (colour) => colour) => {
  if (!confusionsIn({ colours: colours.map(shown), on }).length) return colours;
  const areas = on.map(viewsOf), options = colours.map((colour) => optionsFor(colour, areas, shown)), chosen = colours.map((colour) => viewsOf(shown(colour))), result = [...colours];
  for (let round = 0, moved = true; moved && round < ROUNDS; round++) {
    moved = false;
    for (let i = 0; i < chosen.length; i++) {
      let least = Infinity, best: Option | undefined;
      for (const option of options[i]) {
        // Sorted by what speaks against them anyway, so no later one can win.
        if (option.cost >= least) break;
        let cost = option.cost;
        for (let other = 0; other < chosen.length; other++) if (other !== i) cost += lackBetween(option.views, chosen[other]) * MATTERS;
        if (cost < least) { least = cost; best = option; }
      }
      if (!best || best.colour === result[i]) continue;
      result[i] = best.colour;
      chosen[i] = best.views;
      moved = true;
    }
  }
  return result;
};
