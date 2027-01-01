import type { Object3D, PerspectiveCamera } from 'three';
import type { PosesView } from '@barington/animator';
import type { CrowdView } from '@barington/crowd';
import type { Materials } from '@barington/materials';
import type { Rig } from '@barington/rig';
import type { Light, PaintBox, Palette } from '@barington/style';
import type { UnitsView } from '@barington/units';

export interface FiguresDeps {
  readonly units: UnitsView;
  readonly places: CrowdView;
  readonly poses: PosesView;
  /** Team by unit number. */
  readonly teams: ArrayLike<number>;
  /** The colours of the teams, and of the ground that metal reflects. */
  readonly palette: Palette;
  /** The paints that the materials are shades of. */
  readonly paintBox: PaintBox;
  /** What metal reflects from above. The light in the scene itself is not made here. */
  readonly light: Light;
  readonly rig: Rig;
  readonly materials: Materials;
}

export interface UpdateCommand {
  /** A moment between the last two steps: 0 is the older one, 1 the newer. */
  readonly between: number;
  readonly camera: PerspectiveCamera;
  /** Height of the picture in pixels. Units that look small get a simpler version. */
  readonly height: number;
}

/** How many units the latest update shows with each version. */
export interface FiguresCount {
  readonly near: number;
  readonly middle: number;
  readonly far: number;
}

/** Shows every unit as an animated figure. The graphics card bends the skeletons. */
export interface Figures {
  /** The visible units. Add this to a scene once. */
  readonly object: Object3D;
  /** Simpler versions that are only meant to cast shadows. */
  readonly shadows: Object3D;
  /** Takes in the places of a finished simulation step. Call after crowd. */
  step(dt: number): void;
  /** Prepares the next frame. */
  update(command: UpdateCommand): void;
  /** Metal reflects another light from the next draw on. */
  shine(light: Light): void;
  /** Takes other paints, and other colours for the teams and the ground, from the next draw on. There are as many teams as before. */
  paint(colours: Pick<FiguresDeps, 'palette' | 'paintBox'>): void;
  readonly shown: FiguresCount;
  dispose(): void;
}
