import type { Figures, FiguresDeps } from './contract.ts';

export function createFigures({ units }: FiguresDeps): Figures {
  throw new Error(`not built yet, for ${units.end} units`);
}
