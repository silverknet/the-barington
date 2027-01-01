import type { HudDeps } from '@barington/hud';
import type { Orbit, View } from '@barington/orbit';
import type { PlayCommand, Poser } from '@barington/poser';
import type { Rig } from '@barington/rig';
import type { Screen } from '@barington/screen';

export interface CharacterDeskDeps {
  readonly screen: Screen;
  readonly write: HudDeps['write'];
  readonly rig: Rig;
  /** Where the player drags and scrolls to move the camera. */
  readonly surface?: HTMLElement;
  /** Where the buttons go. Without it there are none. */
  readonly controls?: HTMLElement;
}

/** One character on the meadow, in the light and with the effects of the game, to look at while somebody changes its model. */
export interface CharacterDesk {
  /** What is shown, and from where. Playing it and looking from there gives the same picture again. */
  readonly now: Required<PlayCommand> & View;
  readonly play: Poser['play'];
  readonly look: Orbit['look'];
  /** Shows a new build of the model in the same place, movement and moment, seen from the same side. */
  replace(rig: Rig): void;
  /** Shows the build from before the latest one, or the latest again. Without an earlier one nothing changes. */
  before(shown: boolean): void;
  /** Draws up to this moment, in milliseconds. Call once per frame. */
  frame(now: number): void;
  dispose(): void;
}
