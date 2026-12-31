import type { Material } from './contract.ts';
import { linen } from './linen.ts';

export const teamDark: Material = { ...linen, colour: '#c4c4c4', team: true };
