import type { PositionsView } from '@barington/movement';
import type { Screen } from '@barington/screen';
import type { Light, Palette } from '@barington/style';
import type { UnitsView } from '@barington/units';

export interface RenderDeps {
  readonly units: UnitsView;
  readonly positions: PositionsView;
  readonly screen: Screen;
  readonly palette: Palette;
  readonly light: Light;
}

/** Builds the scene and shows every living unit. */
export interface Render {
  /** Takes in the positions of a finished simulation step. Call after movement. */
  step(dt: number): void;
  /** Draws a moment between the last two steps: 0 is the older one, 1 the newer. */
  draw(between: number): void;
  dispose(): void;
}
