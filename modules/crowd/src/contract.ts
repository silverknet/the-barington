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

export interface SpaceCommand {
  readonly unit: number;
  /** Metres of free space around it. */
  readonly space: number;
}

export interface ShoveCommand {
  readonly unit: number;
  /** Metres it flies, sideways and forwards. */
  readonly x: number;
  readonly z: number;
}

export interface RushCommand {
  readonly unit: number;
  /** How many times as fast as usual. 1 is a normal walk. */
  readonly pace: number;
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
  /** The part of that speed in the direction it looks. Negative when it steps back. */
  readonly ahead: ArrayLike<number>;
}

/** Walks units to where they should be, around each other. */
export interface Crowd {
  /** Puts a unit somewhere, standing still. Do this once after it spawns. */
  place(command: PlaceCommand): void;
  /** Sends a unit to a point. It looks where it walks. Blocked units stand still until there is room. */
  go(command: MoveCommand): void;
  stop(unit: number): void;
  /** Keeps a unit looking at a point, until it is sent somewhere. Send it first to let it look there while it walks. */
  face(command: MoveCommand): void;
  /**
   * How much free space a unit likes to have. It stops before it comes closer to others, and steps aside when others do.
   * Units that were just placed want none.
   */
  keepSpace(command: SpaceCommand): void;
  /** Knocks a unit away, whatever it is doing. It bumps into those behind it. */
  shove(command: ShoveCommand): void;
  /** Lets a unit run. Above a pace of 1 it waits for nobody: it takes the gaps it sees and pushes through the rest. */
  rush(command: RushCommand): void;
  /** Lets others walk through it from now on, for units that lie on the ground. */
  makeRoom(unit: number): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly view: CrowdView;
}
