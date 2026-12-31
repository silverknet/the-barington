export interface MovementDeps {
  readonly capacity: number;
}

export interface MoveCommand {
  readonly unit: number;
  readonly x: number;
  readonly z: number;
}

/** One array per value. Index i is the same unit in every array. Always shows the latest step. */
export interface UnitsView {
  readonly count: number;
  readonly x: ArrayLike<number>;
  readonly z: ArrayLike<number>;
}

export interface Movement {
  /** Adds a unit that stands still and returns its index. Speed is in metres per second. */
  spawn(x: number, z: number, speed: number): number;
  /** Sends a unit in a straight line to a point. */
  move(command: MoveCommand): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly units: UnitsView;
}
