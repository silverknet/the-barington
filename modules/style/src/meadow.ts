import type { Style } from './contract.ts';

/** A placeholder until the art direction is chosen. */
export const meadow: Style = {
  palette: {
    sky: '#a9c7d8',
    ground: '#6f9a48',
    teams: ['#b8433a', '#3f6fae', '#d9a441', '#6b4e8f'],
  },
  paintBox: {
    paints: { steel: '#a9b3bc', brass: '#d6a13a', leather: '#5d3d28', linen: '#efe5cc', ink: '#14171b' },
    leaning: { dark: '#5a4fc0', light: '#fff1d6', strength: 0.3 },
  },
  light: { sun: '#fff1d6', sunStrength: 3.1, above: '#a9c7d8', below: '#8fa6c4', ambientStrength: 1.7 },
  painting: { earth: '#86704a', strokes: 0.16, strokeLength: 6, bare: 0.05, spotSize: 7, softness: 0.3 },
  filter: {
    colours: {
      exposure: 0, temperature: 6500, tint: 0, shadows: '#5a4fc0', lights: '#e6e0ff', strength: 0.5, vividness: 1.05, look: 'none', view: 'standard', gamma: 1,
      curves: { all: [], red: [], green: [], blue: [] },
    },
    glow: { strength: 0.15, size: 0.6, threshold: 0.9 },
    occlusion: { strength: 0.7, radius: 0.8 },
    focus: { blur: 0.8, depth: 0.05, seconds: 0.35, swing: 0.3, sparkle: 0.3 },
    lens: { sharpness: 0.3, fringe: 0, vignette: 0.2, grain: 0 },
  },
};
