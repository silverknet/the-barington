import type { ActionsView } from '@barington/combat';
import type { CrowdView } from '@barington/crowd';
import type { Clip } from '@barington/rig';
import type { UnitsView } from '@barington/units';

/** The movements every unit needs. */
export interface Movements {
  readonly ready: Clip;
  readonly walk: Clip;
  readonly run: Clip;
  readonly swing: Clip;
  readonly thrust: Clip;
  readonly bash: Clip;
  readonly block: Clip;
  readonly struck: Clip;
  readonly taunt: Clip;
  readonly fall: Clip;
}

export interface AnimatorDeps {
  readonly units: UnitsView;
  readonly places: CrowdView;
  readonly actions: ActionsView;
  readonly movements: Movements;
  /** Metres per second at which the feet do not slide. */
  readonly walkSpeed: number;
  readonly runSpeed: number;
}

/** The pose of every unit: a mix of two rows in the table of poses. */
export interface PosesView {
  readonly from: ArrayLike<number>;
  readonly to: ArrayLike<number>;
  /** 0 is all from, 1 is all to. */
  readonly mix: ArrayLike<number>;
}

/** Chooses which movement each unit shows, and flows from one into the next. */
export interface Animator {
  /** Advances time by dt seconds. Call once per drawn frame, so movements stay smooth. */
  step(dt: number): void;
  readonly poses: PosesView;
}
