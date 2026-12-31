import type { Material } from './contract.ts';
import { steel } from './steel.ts';

export const steelDark: Material = { ...steel, colour: '#6d7882', shine: 0.5 };
