import type { Battle, BattleDeps } from './contract.ts';

export function createBattle({ unitCount }: BattleDeps): Battle {
  throw new Error(`not built yet, for ${unitCount} units`);
}
