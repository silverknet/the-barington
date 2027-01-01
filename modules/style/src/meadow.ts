import type { Style } from './contract.ts';

/** A placeholder until the art direction is chosen. */
export const meadow: Style = {
  palette: {
    sky: '#a9c7d8',
    ground: '#6f9a48',
    sun: '#fff1d6',
    shade: '#8fa6c4',
    teams: ['#b8433a', '#3f6fae', '#d9a441', '#6b4e8f'],
  },
  painting: { earth: '#86704a', strokes: 0.16, strokeLength: 6, bare: 0.05, spotSize: 7, softness: 0.3 },
  filter: { shadows: '#5a4fc0', lights: '#e6e0ff', strength: 0.5, vividness: 1.05 },
};
