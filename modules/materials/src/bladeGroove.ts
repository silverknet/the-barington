import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const bladeGroove: Material = { ...steel, colour: '#98a4af' };
