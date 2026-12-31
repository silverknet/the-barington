import type { MoveCommand } from '@barington/movement';
import type { UnitsView } from '@barington/units';

export interface CrowdDeps {
  readonly units: UnitsView;
}

export interface PlaceCommand {
  readonly unit: number;
  readonly x: number;
  readonly z: number;
  /** The direction it looks, any length. */
  readonly facingX: number;
  readonly facingZ: number;
  /** Metres per second. */
  readonly speed: number;
  /** Metres of room it takes, from its centre. */
  readonly radius: number;
}

/** Where every unit is and looks, by unit number. Always shows the latest step. */
export interface CrowdView {
  readonly x: ArrayLike<number>;
  readonly z: ArrayLike<number>;
  /** The direction it looks, one metre long. */
  readonly facingX: ArrayLike<number>;
  readonly facingZ: ArrayLike<number>;
  /** Metres per second it really moves, also when it is pushed or blocked. */
  readonly speed: ArrayLike<number>;
}

/** Walks units to where they should be, around each other. */
export interface Crowd {
  /** Puts a unit somewhere, standing still. Do this once after it spawns. */
  place(command: PlaceCommand): void;
  /** Sends a unit to a point. It looks where it walks. */
  go(command: MoveCommand): void;
  stop(unit: number): void;
  /** Keeps a unit looking at a point, until it is sent somewhere. */
  face(command: MoveCommand): void;
  /** Lets others walk through it from now on, for units that lie on the ground. */
  makeRoom(unit: number): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly view: CrowdView;
}
