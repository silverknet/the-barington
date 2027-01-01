import { colourIn } from '@barington/colour';
import type { Paints, Style } from '@barington/style';
import type { Mix } from './contract.ts';

const PAINTS = Object.freeze(['steel', 'brass', 'leather', 'linen', 'ink'] as const satisfies readonly (keyof Paints)[]);

/** One colour of a mix, by the name that the player reads. */
export interface Entry {
  readonly name: string;
  readonly part: 'paints' | 'teams' | 'world' | 'leaning';
  /** The paint that it is, if it is one. */
  readonly paint?: keyof Paints;
  get(mix: Mix): string;
  set(mix: Mix, colour: string): Mix;
}

/** Every colour that can be chosen, in the order of the panel. */
export function entriesOf({ palette }: Mix): readonly Entry[] {
  return [
    ...PAINTS.map((name): Entry => ({
      name, part: 'paints', paint: name, get: ({ paintBox }) => paintBox.paints[name],
      set: (mix, colour) => ({ ...mix, paintBox: { ...mix.paintBox, paints: { ...mix.paintBox.paints, [name]: colour } } }),
    })),
    ...palette.teams.map((_, team): Entry => ({
      name: `team ${team + 1}`, part: 'teams', get: (mix) => mix.palette.teams[team],
      set: (mix, colour) => ({ ...mix, palette: { ...mix.palette, teams: mix.palette.teams.with(team, colour) } }),
    })),
    { name: 'ground', part: 'world', get: (mix) => mix.palette.ground, set: (mix, ground) => ({ ...mix, palette: { ...mix.palette, ground } }) },
    ...(['dark', 'light'] as const).map((side): Entry => ({
      name: side === 'dark' ? 'dark shades lean to' : 'light shades lean to', part: 'leaning', get: ({ paintBox }) => paintBox.leaning[side],
      set: (mix, colour) => ({ ...mix, paintBox: { ...mix.paintBox, leaning: { ...mix.paintBox.leaning, [side]: colour } } }),
    })),
  ];
}

/** The mix of a style, without the rest. */
export const mixOf = ({ palette, paintBox }: Style): Mix => ({ palette, paintBox });

/** A value inside something that was read from text, when nobody knows what it is. */
const inside = (value: unknown, ...path: readonly (string | number)[]): unknown =>
  path.reduce<unknown>((one, step) => typeof one === 'object' && one !== null ? new Map<string, unknown>(Object.entries(one)).get(String(step)) : undefined, value);

function read(text: string | null): unknown {
  try {
    const kept: unknown = JSON.parse(text ?? '');
    return kept;
  } catch {
    return undefined;
  }
}

/** The mix that was remembered, if every part of it makes sense. What was not remembered stays as it was. */
export function mixFrom(text: string | null, first: Mix): Mix | undefined {
  const kept = read(text), places = new Map<string, unknown>([
    ...PAINTS.map((name) => [name, inside(kept, 'paintBox', 'paints', name)] as const),
    ...first.palette.teams.map((_, team) => [`team ${team + 1}`, inside(kept, 'palette', 'teams', team)] as const),
    ['ground', inside(kept, 'palette', 'ground')],
    ['dark shades lean to', inside(kept, 'paintBox', 'leaning', 'dark')], ['light shades lean to', inside(kept, 'paintBox', 'leaning', 'light')],
  ]);
  const strength = inside(kept, 'paintBox', 'leaning', 'strength');
  if (typeof strength !== 'number' || !(strength >= 0 && strength <= 1)) return undefined;
  let mix: Mix = { ...first, paintBox: { ...first.paintBox, leaning: { ...first.paintBox.leaning, strength } } };
  for (const { name, set } of entriesOf(first)) {
    const colour = colourIn(places.get(name));
    if (!colour) return undefined;
    mix = set(mix, colour);
  }
  return mix;
}

/** The mix as it is written in a style file. */
export function textOf({ palette: { sky, ground, teams }, paintBox: { paints, leaning: { dark, light, strength } } }: Mix): string {
  const list = PAINTS.map((name) => `${name}: '${paints[name]}'`).join(', ');
  return `  palette: {
    sky: '${sky}',
    ground: '${ground}',
    teams: [${teams.map((team) => `'${team}'`).join(', ')}],
  },
  paintBox: {
    paints: { ${list} },
    leaning: { dark: '${dark}', light: '${light}', strength: ${strength} },
  },
`;
}
