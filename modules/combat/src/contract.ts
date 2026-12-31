import type { CrowdView, SpaceCommand } from '@barington/crowd';
import type { MoveCommand } from '@barington/movement';
import type { UnitType } from '@barington/unit-types';
import type { UnitsView } from '@barington/units';

/** What a unit is busy with, as numbers in the arrays. */
export interface Actions {
  readonly none: 0;
  readonly swing: 1;
  readonly struck: 2;
  readonly fall: 3;
}

export interface ActionsView {
  /** One of the numbers in Actions, by unit number. */
  readonly action: ArrayLike<number>;
  /** Goes up by one when an action begins, so the same action twice in a row can be told apart. */
  readonly begun: ArrayLike<number>;
}

/** How combat moves units around. */
export interface Orders {
  go(command: MoveCommand): void;
  stop(unit: number): void;
  face(command: MoveCommand): void;
  keepSpace(command: SpaceCommand): void;
  makeRoom(unit: number): void;
}

export interface CombatDeps {
  readonly units: UnitsView;
  readonly places: CrowdView;
  readonly orders: Orders;
  /** Called when a fallen unit has lain on the ground long enough. */
  readonly remove: (unit: number) => void;
  /** How long the movements take, in seconds. */
  readonly swingSeconds: number;
  readonly struckSeconds: number;
  /** When a swing hits, from 0 to 1. */
  readonly swingLands: number;
  /** How long a fallen unit stays, in seconds. */
  readonly lieSeconds: number;
}

export interface EnlistCommand {
  readonly unit: number;
  readonly team: number;
  readonly type: UnitType;
}

/**
 * Finds enemies, walks to them and fights until one side is gone.
 * Every unit has its own character. A few fight, the others hold back and step in when there is room.
 */
export interface Combat {
  /** Makes a unit fight for a team. Do this once after it spawns. */
  enlist(command: EnlistCommand): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly actions: ActionsView;
  /** Team by unit number. */
  readonly teams: ArrayLike<number>;
}
