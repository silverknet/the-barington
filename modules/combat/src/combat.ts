import type { Combat, CombatDeps } from './contract.ts';

export function createCombat({ units }: CombatDeps): Combat {
  throw new Error(`not built yet, for ${units.end} units`);
}
