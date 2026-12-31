import type { Material } from './contract.ts';
import { linen } from './linen.ts';

export const team: Material = { ...linen, colour: '#ffffff', team: true };
