import type { Effect } from './contract.ts';
import { blood } from './blood.ts';

export const pool: Effect = { ...blood, size: 0.08, speed: 0.7, spread: 1, stain: 1.7, grows: 7 };
