import stone from '../data/stone.json' with { type: 'json' };
import type { Items } from './contract.ts';

export const items: Items = Object.freeze({ stone });
