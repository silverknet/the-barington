import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const blade: Material = { ...steel, colour: { of: 'steel', lighter: 0.55 }, shine: 0.75, grainDepth: 0.25 };
