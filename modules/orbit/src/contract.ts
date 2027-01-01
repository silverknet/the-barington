import type { PerspectiveCamera } from 'three';

export interface OrbitDeps {
  readonly camera: PerspectiveCamera;
  /** Where the player drags and scrolls. Without it the camera only moves by command. */
  readonly surface?: HTMLElement;
}

/** From where the camera looks. */
export interface View {
  /** Degrees around what it looks at. 0 is in front of it, and 90 on its left hand. */
  readonly turn: number;
  /** Degrees above the horizon. */
  readonly height: number;
  /** How far away. */
  readonly metres: number;
  /** Metres above the ground that are in the middle of the picture. */
  readonly aim: number;
}

/** Moves a camera around something that stands in the middle of the world and looks along z. */
export interface Orbit {
  readonly view: View;
  /** Looks from there at once. What is left out stays as it is, and the camera never goes below the ground. */
  look(view: Partial<View>): void;
  /** Lets go of the surface. */
  dispose(): void;
}
