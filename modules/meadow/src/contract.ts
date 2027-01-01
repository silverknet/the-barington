import type { Object3D } from 'three';
import type { Painting, Palette } from '@barington/style';

export interface MeadowDeps {
  readonly palette: Palette;
  readonly painting: Painting;
}

/** A flat, painted ground without end: one colour with light brush strokes, and bare spots. */
export interface Meadow {
  /** Add this to a scene once. */
  readonly object: Object3D;
  /** Paints it again with other colours or another brush. */
  paint(look: MeadowDeps): void;
  dispose(): void;
}
