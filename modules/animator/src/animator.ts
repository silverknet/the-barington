import type { Animator, AnimatorDeps } from './contract.ts';

export function createAnimator({ units }: AnimatorDeps): Animator {
  throw new Error(`not built yet, for ${units.end} units`);
}
