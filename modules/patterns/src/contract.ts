import type { Grain } from '@barington/materials';

export interface PatternRequest {
  readonly kind: Grain | 'clouds' | 'strokes';
  /** Width and height in pixels, a power of two. */
  readonly size: number;
}

/** A square picture that repeats without a seam. */
export interface Tile {
  readonly size: number;
  /** Height of the surface from 0 to 1, row by row. */
  readonly values: ArrayLike<number>;
}

/** Draws a pattern with maths alone. The same request always gives the same picture. */
export type DrawPattern = (request: PatternRequest) => Tile;
