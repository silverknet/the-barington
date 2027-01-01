import type { CrowdView, RushCommand, ShoveCommand, SpaceCommand } from '@barington/crowd';
import type { MoveCommand } from '@barington/movement';
import type { UnitType } from '@barington/unit-types';
import type { UnitsView } from '@barington/units';

/** What a unit is busy with, as numbers in the arrays. */
export interface Actions {
  readonly none: 0;
  readonly swing: 1;
  readonly struck: 2;
  readonly fall: 3;
  /** Quicker and further than a swing, but it hurts less. */
  readonly thrust: 4;
  /** A blow with the shield. Hardly hurts, but throws the enemy back, also when it blocks. */
  readonly bash: 5;
  /** Holds up the shield, which stops most of a swing or a thrust. */
  readonly block: 6;
  /** Raises its sword at the enemy. */
  readonly taunt: 7;
}

/** How long a movement takes, in seconds. */
export interface Timing {
  readonly seconds: number;
}

export interface BlowTiming extends Timing {
  /** When it hits, from 0 to 1. */
  readonly lands: number;
}

export interface Timings {
  readonly swing: BlowTiming;
  readonly thrust: BlowTiming;
  readonly bash: BlowTiming;
  readonly block: Timing;
  readonly struck: Timing;
  readonly taunt: Timing;
}

export interface ActionsView {
  /** One of the numbers in Actions, by unit number. */
  readonly action: ArrayLike<number>;
  /** Goes up by one when an action begins, so the same action twice in a row can be told apart. */
  readonly begun: ArrayLike<number>;
}

/** The blows that hit someone in the latest step. */
export interface HitsView {
  /** How many of the numbers in the lists below are from this step. */
  readonly count: number;
  /** Who was hit. */
  readonly victim: ArrayLike<number>;
  /** Direction of the blow, one metre long. */
  readonly towardsX: ArrayLike<number>;
  readonly towardsZ: ArrayLike<number>;
  /** Health that it took away. */
  readonly damage: ArrayLike<number>;
  /** 1 when a shield stopped most of it. */
  readonly blocked: ArrayLike<number>;
}

/** How combat moves units around. */
export interface Orders {
  go(command: MoveCommand): void;
  stop(unit: number): void;
  face(command: MoveCommand): void;
  keepSpace(command: SpaceCommand): void;
  shove(command: ShoveCommand): void;
  rush(command: RushCommand): void;
  makeRoom(unit: number): void;
}

export interface CombatDeps {
  readonly units: UnitsView;
  readonly places: CrowdView;
  readonly orders: Orders;
  /** Called when a fallen unit has lain on the ground long enough. */
  readonly remove: (unit: number) => void;
  readonly timings: Timings;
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
 * Those who start close together are a warband: now and then they charge together, right through the enemy line.
 */
export interface Combat {
  /** Makes a unit fight for a team. Do this once after it spawns, when it stands in its place. */
  enlist(command: EnlistCommand): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
  readonly actions: ActionsView;
  readonly hits: HitsView;
  /** Team by unit number. */
  readonly teams: ArrayLike<number>;
}
