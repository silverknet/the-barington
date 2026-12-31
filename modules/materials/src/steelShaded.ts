import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const steelShaded: Material = { ...steel, colour: '#8a959f' };
