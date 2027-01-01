import type { Filter, Painting, Palette, Style } from '@barington/style';
import type { ControlGroup } from '@barington/tuner';

/** What the battle looks like right now. Without a filter, colours are as they are. */
export interface Look {
  readonly palette: Palette;
  readonly painting: Painting;
  readonly filter: Filter | undefined;
}

/** The parts of a style that can be tuned while the battle runs. Every change shows the whole look again. */
export function controlsFor(style: Style, show: (look: Look) => void): readonly ControlGroup[] {
  let { palette, painting, filter } = style, filtered = true;
  const refresh = () => show({ palette, painting, filter: filtered ? filter : undefined });
  const colour = (label: string, value: string, change: (value: string) => void) =>
    ({ kind: 'colour', label, value, change(wanted: string) { change(wanted); refresh(); } }) as const;
  const number = (label: string, value: number, least: number, most: number, change: (value: number) => void) =>
    ({ kind: 'number', label, value, least, most, change(wanted: number) { change(wanted); refresh(); } }) as const;

  return [
    { title: 'Ground', controls: [
      colour('Green', palette.ground, (ground) => { palette = { ...palette, ground }; }),
      colour('Brown', painting.earth, (earth) => { painting = { ...painting, earth }; }),
      number('Brush strokes', painting.strokes, 0, 0.6, (strokes) => { painting = { ...painting, strokes }; }),
      number('Stroke length', painting.strokeLength, 1, 25, (strokeLength) => { painting = { ...painting, strokeLength }; }),
      number('Amount of brown', painting.bare, 0, 0.5, (bare) => { painting = { ...painting, bare }; }),
      number('Size of spots', painting.spotSize, 1, 40, (spotSize) => { painting = { ...painting, spotSize }; }),
      number('Soft edges', painting.softness, 0, 1, (softness) => { painting = { ...painting, softness }; }),
    ] },
    { title: 'Tint over everything', controls: [
      { kind: 'switch', label: 'Post effects', value: true, change(wanted) { filtered = wanted; refresh(); } },
      colour('Shadows', filter.shadows, (shadows) => { filter = { ...filter, shadows }; }),
      colour('Lights', filter.lights, (lights) => { filter = { ...filter, lights }; }),
      number('Strength', filter.strength, 0, 1, (strength) => { filter = { ...filter, strength }; }),
      number('Vividness', filter.vividness, 0, 2, (vividness) => { filter = { ...filter, vividness }; }),
    ] },
  ];
}
