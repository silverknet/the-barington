import type { Item } from './contract.ts';
import { stone } from './stone.ts';

export const bigStone: Item = {
  ...stone,
  weight: 9,
};
