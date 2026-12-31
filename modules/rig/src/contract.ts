import type { AnimationClip, Object3D } from 'three';

/** A loaded glTF file with one skeleton. */
export interface Model {
  readonly scene: Object3D;
  readonly animations: readonly AnimationClip[];
}

/** A movement, as rows in the table of poses. */
export interface Clip {
  readonly name: string;
  readonly start: number;
  readonly rows: number;
  readonly seconds: number;
  /** Whether the last row flows into the first. */
  readonly repeats: boolean;
  /** When its blow lands, from 0 to 1. 0 for movements without a blow. */
  readonly lands: number;
}

/** One version of the mesh. Every point follows exactly one bone. */
export interface Shape {
  /** x, y, z per point, in metres. */
  readonly points: ArrayLike<number>;
  readonly bones: ArrayLike<number>;
  /** Number of the material, per point. */
  readonly materials: ArrayLike<number>;
  /** How much light reaches it, from 0 to 1, per point. */
  readonly light: ArrayLike<number>;
  /** Three points per triangle. */
  readonly triangles: ArrayLike<number>;
}

export interface Rig {
  readonly near: Shape;
  readonly middle: Shape;
  readonly far: Shape;
  readonly clips: readonly Clip[];
  /** Every pose of every movement: 12 numbers per bone, the top three rows of its matrix. */
  readonly poses: ArrayLike<number>;
  readonly boneCount: number;
  /** Metres per second at which the feet do not slide. */
  readonly walkSpeed: number;
  readonly runSpeed: number;
}

/** Turns a skeleton with movements into plain tables that a graphics card can read for thousands of units at once. */
export type BakeRig = (model: Model) => Rig;
