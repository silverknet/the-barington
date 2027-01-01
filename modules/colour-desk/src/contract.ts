import type { HudDeps } from '@barington/hud';
import type { Mix, MixerDeps } from '@barington/mixer';
import type { Rig } from '@barington/rig';
import type { Screen } from '@barington/screen';

export interface ColourDeskDeps {
  readonly screen: Screen;
  readonly write: HudDeps['write'];
  readonly rig: Rig;
  /** Where the player drags and scrolls to move the camera. */
  readonly surface?: HTMLElement;
  /** Shows the panel to mix colours. */
  readonly mixing?: Omit<MixerDeps, 'style' | 'sunOnGround' | 'materials' | 'change'>;
}

/** A few knights of every team, who stand still on the meadow in the light of the game, to choose colours by. */
export interface ColourDesk {
  /** The colours as they are now. */
  readonly mix: Mix;
  /** Draws up to this moment, in milliseconds. Call once per frame. */
  frame(now: number): void;
  dispose(): void;
}
