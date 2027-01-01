/** Colours are written as #rrggbb. */
export interface Palette {
  readonly sky: string;
  readonly ground: string;
  readonly sun: string;
  readonly shade: string;
  /** Tints whole units, one colour per team. */
  readonly teams: readonly string[];
}

/** How the ground is painted. Its main colour is in the palette. */
export interface Painting {
  /** Colour of the bare spots, as #rrggbb. */
  readonly earth: string;
  /** How much lighter than the ground the lightest brush strokes are. 0 hides them, 1 makes them twice as light. */
  readonly strokes: number;
  /** Metres that a brush stroke is long. */
  readonly strokeLength: number;
  /** Share of the ground that is bare, from 0 to 1. */
  readonly bare: number;
  /** Metres across, for a usual bare spot. */
  readonly spotSize: number;
  /** The edge of a bare spot, from 0, sharp, to 1, blurred. */
  readonly softness: number;
}

/** Colours the finished picture. */
export interface Filter {
  /** Tints of what is dark and of what is light, as #rrggbb. Any grey changes nothing. */
  readonly shadows: string;
  readonly lights: string;
  /** How strong the tints are, from 0 to 1. */
  readonly strength: number;
  /** How strong all colours are: 0 is black and white, 1 leaves them as they are. */
  readonly vividness: number;
}

/** Everything that decides how a game looks. */
export interface Style {
  readonly palette: Palette;
  readonly painting: Painting;
  readonly filter: Filter;
}

export interface Styles {
  readonly meadow: Style;
}
