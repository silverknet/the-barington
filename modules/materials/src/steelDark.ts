import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const steelDark: Material = { ...steel, colour: { of: 'steel', lighter: -0.31 }, shine: 0.5 };
