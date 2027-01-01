import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const brass: Material = { ...steel, colour: { of: 'brass', lighter: 0 }, shine: 0.5, grainDepth: 0.35 };
