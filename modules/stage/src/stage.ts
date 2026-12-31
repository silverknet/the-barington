import type { Stage, StageDeps } from './contract.ts';

export function createStage({ reach }: StageDeps): Stage {
  throw new Error(`not built yet, for ${reach} metres`);
}
