/** How one sort of particle looks and moves. */
export interface Effect {
  /** Written as #rrggbb. */
  readonly colour: string;
  /** How much of that colour shines by itself, from 0 to 1. The sun lights the rest. */
  readonly glow: number;
  /** Metres across in the air, for the biggest ones. The faster it flies, the longer it looks. */
  readonly size: number;
  /** Metres per second at the start, for the quickest ones. */
  readonly speed: number;
  /** From 0, all in one direction, to 1, in every direction. */
  readonly spread: number;
  /** Seconds in the air at most. */
  readonly seconds: number;
  /** Metres across on the ground, for the biggest ones. 0 leaves nothing behind. */
  readonly stain: number;
  /** Seconds before a stain is that big. */
  readonly grows: number;
}

/** The order is the effect's number on the graphics card. */
export interface Effects {
  readonly blood: Effect;
  /** What runs out of someone who has fallen. */
  readonly pool: Effect;
  /** Steel on steel. */
  readonly sparks: Effect;
}
