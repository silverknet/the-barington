import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const blade: Material = { ...steel, colour: '#d5dde4', shine: 0.75, grainDepth: 0.25 };
