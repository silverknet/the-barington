/** Colours are written as #rrggbb. */
export interface Palette {
  readonly sky: string;
  readonly ground: string;
  readonly sun: string;
  readonly shade: string;
  /** Tints whole units, one colour per team. */
  readonly teams: readonly string[];
}

export interface Palettes {
  readonly meadow: Palette;
}
