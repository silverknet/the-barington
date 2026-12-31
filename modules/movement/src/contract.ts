import type { UnitsView } from '@barington/units';

export interface MovementDeps {
  readonly units: UnitsView;
}

export interface PlaceCommand {
  readonly unit: number;
  readonly x: number;
  readonly z: number;
  /** Metres per second. */
  readonly speed: number;
}

export interface MoveCommand {
  readonly unit: number;
  readonly x: number;
  readonly z: number;
}

/** Where every unit is, by unit number, in metres. Always shows the latest step. */
export interface PositionsView {
  readonly x: ArrayLike<number>;
  readonly z: ArrayLike<number>;
}

export interface Movement {
  /** Puts a unit somewhere, standing still. Do this once after it spawns. */
  place(command: PlaceCommand): void;
  /** Sends a unit in a straight line to a point. */
  move(command: MoveCommand): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly positions: PositionsView;
}
