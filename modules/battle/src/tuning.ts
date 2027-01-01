import { listLooks, listViews } from '@barington/grading';
import type { Colours, CurvePoint, Curves, Filter, Light, Painting, Palette, Style } from '@barington/style';
import type { ControlGroup } from '@barington/tuner';

/** What the battle looks like right now. Without a filter, colours are as they are. */
export interface Appearance {
  readonly palette: Palette;
  readonly light: Light;
  readonly painting: Painting;
  readonly filter: Filter | undefined;
}

/** A curve that changes nothing, but has points to drag. */
const STRAIGHT: readonly CurvePoint[] = Object.freeze([[0, 0], [1, 1]] as const);

/** The parts of a style that can be tuned while the battle runs. Every change shows everything again. */
export function controlsFor(style: Style, show: (appearance: Appearance) => void): readonly ControlGroup[] {
  let { palette, light, painting, filter } = style, filtered = true;
  const { colours, glow, occlusion, focus, lens } = filter;
  const refresh = () => show({ palette, light, painting, filter: filtered ? filter : undefined });

  const colour = (label: string, value: string, change: (value: string) => void) =>
    ({ kind: 'colour', label, value, change(wanted: string) { change(wanted); refresh(); } }) as const;
  const number = (label: string, value: number, least: number, most: number, change: (value: number) => void) =>
    ({ kind: 'number', label, value, least, most, change(wanted: number) { change(wanted); refresh(); } }) as const;
  const choice = <Option extends string>(label: string, value: Option, options: readonly Option[], change: (value: Option) => void) =>
    ({ kind: 'choice', label, value, options, change(wanted: string) {
      const chosen = options.find((option) => option === wanted);
      if (chosen) change(chosen);
      refresh();
    } }) as const;

  const recolour = (change: Partial<Colours>) => { filter = { ...filter, colours: { ...filter.colours, ...change } }; };
  const curve = (label: string, name: keyof Curves) =>
    ({ kind: 'curve', label, value: colours.curves[name].length ? colours.curves[name] : STRAIGHT, change(points: readonly CurvePoint[]) {
      recolour({ curves: { ...filter.colours.curves, [name]: points } });
      refresh();
    } }) as const;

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
    { title: 'Light', controls: [
      number('Sunlight', light.sunStrength, 0, 8, (sunStrength) => { light = { ...light, sunStrength }; }),
      colour('Sun colour', light.sun, (sun) => { light = { ...light, sun }; }),
      number('Ambient light', light.ambientStrength, 0, 6, (ambientStrength) => { light = { ...light, ambientStrength }; }),
      colour('Ambient from above', light.above, (above) => { light = { ...light, above }; }),
      colour('Ambient from below', light.below, (below) => { light = { ...light, below }; }),
    ] },
    { title: 'Colours', controls: [
      { kind: 'switch', label: 'Post effects', value: true, change(wanted) { filtered = wanted; refresh(); } },
      choice('View', colours.view, listViews(), (view) => recolour({ view })),
      choice('Contrast', colours.look, listLooks(), (look) => recolour({ look })),
      number('Exposure', colours.exposure, -2, 2, (exposure) => recolour({ exposure })),
      number('Gamma', colours.gamma, 0.5, 2, (gamma) => recolour({ gamma })),
      number('Temperature', colours.temperature, 3000, 12000, (temperature) => recolour({ temperature })),
      number('Tint', colours.tint, -100, 100, (tint) => recolour({ tint })),
      colour('Shadows', colours.shadows, (shadows) => recolour({ shadows })),
      colour('Lights', colours.lights, (lights) => recolour({ lights })),
      number('Strength', colours.strength, 0, 1, (strength) => recolour({ strength })),
      number('Vividness', colours.vividness, 0, 2, (vividness) => recolour({ vividness })),
    ] },
    { title: 'Curves', folded: true, controls: [curve('Curve', 'all'), curve('Red curve', 'red'), curve('Green curve', 'green'), curve('Blue curve', 'blue')] },
    { title: 'Glow, shade and focus', controls: [
      number('Glow', glow.strength, 0, 1, (strength) => { filter = { ...filter, glow: { ...filter.glow, strength } }; }),
      number('Glow size', glow.size, 0, 1, (size) => { filter = { ...filter, glow: { ...filter.glow, size } }; }),
      number('Glow from', glow.threshold, 0, 3, (threshold) => { filter = { ...filter, glow: { ...filter.glow, threshold } }; }),
      number('Corner shade', occlusion.strength, 0, 1, (strength) => { filter = { ...filter, occlusion: { ...filter.occlusion, strength } }; }),
      number('Shade reach', occlusion.radius, 0.1, 4, (radius) => { filter = { ...filter, occlusion: { ...filter.occlusion, radius } }; }),
      number('Focus blur', focus.blur, 0, 1, (blur) => { filter = { ...filter, focus: { ...filter.focus, blur } }; }),
      number('Focus depth', focus.depth, 0, 0.5, (depth) => { filter = { ...filter, focus: { ...filter.focus, depth } }; }),
      number('Focus time', focus.seconds, 0, 2, (seconds) => { filter = { ...filter, focus: { ...filter.focus, seconds } }; }),
      number('Focus swing', focus.swing, 0, 1, (swing) => { filter = { ...filter, focus: { ...filter.focus, swing } }; }),
      number('Light discs', focus.sparkle, 0, 1, (sparkle) => { filter = { ...filter, focus: { ...filter.focus, sparkle } }; }),
    ] },
    { title: 'Lens', folded: true, controls: [
      number('Sharpness', lens.sharpness, 0, 1, (sharpness) => { filter = { ...filter, lens: { ...filter.lens, sharpness } }; }),
      number('Colour fringe', lens.fringe, 0, 1, (fringe) => { filter = { ...filter, lens: { ...filter.lens, fringe } }; }),
      number('Dark corners', lens.vignette, 0, 1, (vignette) => { filter = { ...filter, lens: { ...filter.lens, vignette } }; }),
      number('Grain', lens.grain, 0, 1, (grain) => { filter = { ...filter, lens: { ...filter.lens, grain } }; }),
    ] },
  ];
}
