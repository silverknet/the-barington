import type { Crowd, CrowdDeps } from './contract.ts';

export function createCrowd({ units }: CrowdDeps): Crowd {
  throw new Error(`not built yet, for ${units.end} units`);
}
