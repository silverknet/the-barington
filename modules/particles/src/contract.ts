import type { Object3D } from 'three';
import type { Effects } from '@barington/effects';

export interface ParticlesDeps {
  readonly effects: Effects;
  /** How many there can be at once, in the air and on the ground together. */
  readonly capacity: number;
}

export interface BurstCommand {
  readonly effect: keyof Effects;
  /** Where they start, in metres. y is the height above the ground. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Direction along the ground that they fly in, one metre long. */
  readonly towardsX: number;
  readonly towardsZ: number;
  readonly count: number;
}

/**
 * Small things that fly, fall and may leave a stain on the ground.
 * The graphics card moves them, so they cost nothing after their first frame.
 * Stains stay until their room is needed. Then the oldest fade first.
 */
export interface Particles {
  /** Add this to a scene once. */
  readonly object: Object3D;
  burst(command: BurstCommand): void;
  /** Advances time by dt seconds, and shows what burst since the last time. */
  step(dt: number): void;
  dispose(): void;
}
