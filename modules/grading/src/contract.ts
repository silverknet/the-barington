import type { Colours, CurvePoint, Look, View } from '@barington/style';

/** Red, green and blue. */
export type Rgb = readonly [number, number, number];

/** Turns light in the scene, where 1 is a white wall in the sun, into what the screen shows, from 0 to 1. */
export type Grade = (colours: Colours, light: Rgb) => Rgb;

/**
 * Every colour worked out beforehand, so that all of this costs the graphics card one look into a table.
 * In each direction, step i stands for light of `darkest` times 2 to the power of `stops * i / (size - 1)`, but step 0 for none.
 */
export interface Table {
  /** Steps in each direction: red first, then green, then blue. */
  readonly size: number;
  readonly darkest: number;
  readonly stops: number;
  /** Four numbers per colour: red, green, blue, and 1. */
  readonly values: ArrayLike<number>;
}

export type BakeTable = (colours: Colours, size: number) => Table;

/** The height of the smooth curve through these points. It never rises above or falls below the points next to it. */
export type CurveAt = (points: readonly CurvePoint[], x: number) => number;

/** Every name there is, in a good order to choose from. */
export type ListViews = () => readonly View[];
export type ListLooks = () => readonly Look[];
