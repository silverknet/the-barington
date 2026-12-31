/**
 * A number from 0 up to 1 that looks random, but is always the same for the same whole numbers.
 * Give every use its own `use`, so that a unit that is fast is not also always brave.
 */
export type Chance = (a: number, b: number, use: number) => number;
