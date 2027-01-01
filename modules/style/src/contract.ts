/** Colours are written as #rrggbb. */
export interface Palette {
  readonly sky: string;
  readonly ground: string;
  /** Tints whole units, one colour per team. */
  readonly teams: readonly string[];
}

/** What things are made of. Each paint is one colour, written as #rrggbb, and everything of that material is a shade of it. */
export interface Paints {
  readonly steel: string;
  readonly brass: string;
  readonly leather: string;
  readonly linen: string;
  /** What is nearly black, such as the gap in a helmet. */
  readonly ink: string;
}

/** Where the shades of all paints lean to, so that they look like parts of one picture. Only the hue of both colours counts. */
export interface Leaning {
  readonly dark: string;
  readonly light: string;
  /** From 0, not at all, to 1. */
  readonly strength: number;
}

export interface PaintBox {
  readonly paints: Paints;
  readonly leaning: Leaning;
}

/** A paint by its name, or a lighter or darker shade of it. */
export interface Shade {
  readonly of: keyof Paints;
  /** From -1, black, by 0, the paint itself, to 1, white. */
  readonly lighter: number;
}

/** A shade of a paint, or a colour of its own, written as #rrggbb. */
export type Colour = Shade | string;

/** The light that falls on everything. Colours are written as #rrggbb. */
export interface Light {
  /** The sun casts the shadows. A strength of 3 is a clear day. */
  readonly sun: string;
  readonly sunStrength: number;
  /** Light from all sides, which is all that shadows get: what comes from above, what comes back from the ground, and the strength of both. */
  readonly above: string;
  readonly below: string;
  readonly ambientStrength: number;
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

/** How brightness in the scene becomes a colour on the screen, like the view transform in Blender. */
export type View = 'standard' | 'agx' | 'filmic' | 'aces' | 'neutral';

/** Contrast on top of a view, like the looks in Blender. */
export type Look =
  | 'none' | 'punchy' | 'very high contrast' | 'high contrast' | 'medium high contrast' | 'medium low contrast' | 'low contrast' | 'very low contrast';

/** What comes in and what goes out, both from 0, black, to 1, white. */
export type CurvePoint = readonly [number, number];

/** Smooth curves through their points, from left to right. Without points a curve changes nothing. */
export interface Curves {
  readonly all: readonly CurvePoint[];
  readonly red: readonly CurvePoint[];
  readonly green: readonly CurvePoint[];
  readonly blue: readonly CurvePoint[];
}

/** Everything that changes colours, in the order it happens. */
export interface Colours {
  /** Brightness in stops. Each one doubles the light. */
  readonly exposure: number;
  /** The light in degrees Kelvin that should look white. 6500 changes nothing, more is warmer. */
  readonly temperature: number;
  /** From -100, greener, to 100, more magenta. */
  readonly tint: number;
  /** Tints of what is dark and of what is light, as #rrggbb. Any grey changes nothing. */
  readonly shadows: string;
  readonly lights: string;
  /** How strong both tints are, from 0 to 1. */
  readonly strength: number;
  /** How strong all colours are: 0 is black and white, 1 leaves them as they are. */
  readonly vividness: number;
  readonly look: Look;
  readonly view: View;
  /** Brightness of the middle tones. 1 changes nothing, more is brighter. */
  readonly gamma: number;
  readonly curves: Curves;
}

/** Light that spills over from what is bright. */
export interface Glow {
  /** From 0 to 1. At 0 this effect costs nothing, like every effect. */
  readonly strength: number;
  /** From 0, close to the light, to 1, over the whole picture. */
  readonly size: number;
  /** Only what is brighter than this glows. White paper in the shade is about 1. */
  readonly threshold: number;
}

/** Shade in corners and where things touch. */
export interface Occlusion {
  /** From 0 to 1. */
  readonly strength: number;
  /** Metres that the shade reaches. */
  readonly radius: number;
}

/** Blur in front of and behind what is in the middle of the picture, like a camera that somebody holds and focuses by hand. */
export interface Focus {
  /** From 0 to 1. */
  readonly blur: number;
  /** How deep the sharp part is, from 0 to 1: a share of the distance to the middle. A longer lens keeps about the same metres sharp. */
  readonly depth: number;
  /** Until the lens has found what is new in the middle. */
  readonly seconds: number;
  /** How far the lens goes past it first, from 0, not at all, to 1. */
  readonly swing: number;
  /** How much bright spots turn into discs of light, from 0 to 1. */
  readonly sparkle: number;
}

/** What a real lens and film do to a picture, each from 0 to 1. */
export interface Lens {
  readonly sharpness: number;
  /** Colours come apart towards the edges of the picture. */
  readonly fringe: number;
  /** Darker corners. */
  readonly vignette: number;
  readonly grain: number;
}

/** What happens to the finished picture. */
export interface Filter {
  readonly colours: Colours;
  readonly glow: Glow;
  readonly occlusion: Occlusion;
  readonly focus: Focus;
  readonly lens: Lens;
}

/** Everything that decides how a game looks. */
export interface Style {
  readonly palette: Palette;
  readonly paintBox: PaintBox;
  readonly light: Light;
  readonly painting: Painting;
  readonly filter: Filter;
}

export interface Styles {
  readonly meadow: Style;
}
