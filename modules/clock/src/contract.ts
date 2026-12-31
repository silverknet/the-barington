export interface ClockDeps {
  /** Seconds of game time per simulation step. */
  readonly stepSeconds: number;
}

/** Turns drawn frames, which come at any rate, into simulation steps that always have the same length. */
export interface Clock {
  /** Call first in every frame, with the browser's time in milliseconds. */
  tick(now: number): void;
  /** How many steps to simulate in this frame. */
  readonly steps: number;
  /** Where to draw between the previous step and the latest, from 0 to 1. */
  readonly between: number;
  /** Seconds that pass in the game this frame. Short even after a long pause. */
  readonly seconds: number;
  /** Real time since the previous frame. */
  readonly frameMs: number;
}
