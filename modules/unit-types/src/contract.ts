/** What a kind of unit is. What it does lives in the systems. */
export interface UnitType {
  readonly health: number;
  /** Health one hit takes away. */
  readonly damage: number;
  /** Metres between two fighters when a hit lands. */
  readonly reach: number;
  /** Seconds of rest between two swings. */
  readonly rest: number;
  /** Metres per second. */
  readonly speed: number;
  /** Metres of room it takes, from its centre. */
  readonly radius: number;
}

export interface UnitTypes {
  readonly knight: UnitType;
}
