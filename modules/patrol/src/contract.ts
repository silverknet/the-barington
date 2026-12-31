import type { MoveCommand, PositionsView } from '@barington/movement';
import type { UnitsView } from '@barington/units';

export interface PatrolDeps {
  readonly units: UnitsView;
  readonly positions: PositionsView;
  readonly move: (command: MoveCommand) => void;
}

/** Two points, in metres, that a unit walks between. */
export interface Route {
  readonly unit: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
}

export interface Patrol {
  /** Sends a unit to the end of its route, and then back and forth until it dies. */
  assign(route: Route): void;
  /** Turns around every unit that has arrived. */
  step(dt: number): void;
}
