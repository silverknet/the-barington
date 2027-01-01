import type { Material } from './contract.ts';
import { leather } from './leather.ts';

export const leatherLight: Material = { ...leather, colour: { of: 'leather', lighter: 0.14 } };
