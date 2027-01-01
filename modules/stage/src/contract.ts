import type { Object3D, PerspectiveCamera } from 'three';
import type { Screen } from '@barington/screen';
import type { Light, Palette } from '@barington/style';

export interface StageDeps {
  readonly screen: Screen;
  /** Only the colour of the sky behind everything is used. */
  readonly palette: Palette;
  readonly light: Light;
  /** Where the player drags and scrolls to move the camera. Without it the camera stands still. */
  readonly surface?: HTMLElement;
  /** Metres from the centre that the action takes place in, for the first view. */
  readonly reach: number;
}

/** The light and the camera. */
export interface Stage {
  readonly camera: PerspectiveCamera;
  /** Changes the light from the next draw on. */
  shine(light: Light): void;
  add(object: Object3D): void;
  /** Adds something that casts a shadow but is never seen itself. */
  addShadows(object: Object3D): void;
  /** Follows the player's hand and the shape of the screen. Call before anything that looks at the camera. */
  moveCamera(): void;
  /** Takes the seconds since the previous picture, for effects that need time. */
  draw(seconds: number): void;
  dispose(): void;
}
