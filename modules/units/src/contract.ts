export interface UnitsDeps {
  readonly capacity: number;
}

/**
 * Which units exist. A unit keeps its number for life, and that number is its index
 * in the arrays of every module. After it is removed, a new unit may get the number.
 */
export interface UnitsView {
  /** Loop from 0 up to this. Numbers in between can be free, so check alive. */
  readonly end: number;
  /** 1 for a living unit, 0 for a free number. Its length is the capacity. */
  readonly alive: ArrayLike<number>;
}

export interface Units {
  /** Creates a unit and returns its number. */
  spawn(): number;
  remove(unit: number): void;
  readonly view: UnitsView;
}
