import type { Object3D } from 'three';
import type { Palette } from '@barington/style';

export interface MeadowDeps {
  readonly palette: Palette;
  /** Metres from the centre that the action takes place in. The ground is finest there. */
  readonly reach: number;
}

/** A flat ground of low poly triangles, with tufts of grass wherever the camera looks. */
export interface Meadow {
  /** Add this to a scene once. */
  readonly object: Object3D;
  dispose(): void;
}
