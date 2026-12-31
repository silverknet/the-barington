import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const brass: Material = { ...steel, colour: '#d6a13a', shine: 0.5, grainDepth: 0.35 };
