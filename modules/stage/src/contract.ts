import type { Object3D, PerspectiveCamera } from 'three';
import type { Screen } from '@barington/screen';
import type { Palette } from '@barington/style';

export interface StageDeps {
  readonly screen: Screen;
  readonly palette: Palette;
  /** Where the player drags and scrolls to move the camera. Without it the camera stands still. */
  readonly surface?: HTMLElement;
  /** Metres from the centre that the action takes place in, for the first view. */
  readonly reach: number;
}

/** The ground, the light and the camera. */
export interface Stage {
  readonly camera: PerspectiveCamera;
  add(object: Object3D): void;
  /** Adds something that casts a shadow but is never seen itself. */
  addShadows(object: Object3D): void;
  /** Follows the player's hand and the shape of the screen. Call before anything that looks at the camera. */
  moveCamera(): void;
  draw(): void;
  dispose(): void;
}
