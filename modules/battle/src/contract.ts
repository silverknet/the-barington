import type { HudDeps } from '@barington/hud';
import type { Rig } from '@barington/rig';
import type { Screen } from '@barington/screen';
import type { TunerDeps } from '@barington/tuner';

export interface BattleDeps {
  readonly screen: Screen;
  readonly write: HudDeps['write'];
  readonly rig: Rig;
  /** Knights in total, split over two armies. */
  readonly unitCount: number;
  /** Where the player drags and scrolls to move the camera. */
  readonly surface?: HTMLElement;
  /** Shows a panel to tune the look while the battle runs. */
  readonly tuning?: Omit<TunerDeps, 'groups'>;
}

/** Two armies that fight until one is gone. */
export interface Battle {
  /** Simulates and draws up to this moment, in milliseconds. Call once per frame. */
  frame(now: number): void;
  /** Units still on their feet, by team. */
  readonly standing: ArrayLike<number>;
  dispose(): void;
}
