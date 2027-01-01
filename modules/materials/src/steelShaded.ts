import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const steelShaded: Material = { ...steel, colour: { of: 'steel', lighter: -0.16 } };
