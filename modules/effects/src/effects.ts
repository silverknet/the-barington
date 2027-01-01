import { blood } from './blood.ts';
import type { Effects } from './contract.ts';
import { pool } from './pool.ts';
import { sparks } from './sparks.ts';

export const effects: Effects = { blood, pool, sparks };
