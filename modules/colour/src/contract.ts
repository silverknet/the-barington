import type { Colour, PaintBox } from '@barington/style';

/** Red, green and blue light, from 0 to 1 for what a screen can show. Half the light is 0.5. */
export type Rgb = readonly [number, number, number];

/** From a colour written as #rrggbb to light, and back. What a screen cannot show is cut off. */
export type LightOf = (colour: string) => Rgb;
export type Write = (light: Rgb) => string;

/** This text, if it is a colour that is written as #rrggbb. Small and large letters are the same. */
export type ColourIn = (value: unknown) => string | undefined;

/** From light to the number that a screen wants for it, both from 0 to 1. */
export type ToScreen = (light: number) => number;

/** A colour as our eyes judge it. Equal steps in any of these look about equally large. */
export interface Seen {
  /** From 0, black, to 1, white. 0.5 looks halfway between them. */
  readonly lightness: number;
  /** How colourful it is. 0 is grey, and the strongest colour of a screen is about 0.3. */
  readonly strength: number;
  /** Degrees around the circle of colours: about 30 is red, 110 yellow, 140 green, 260 blue and 330 pink. */
  readonly hue: number;
}

export type See = (colour: string) => Seen;

/** Writes a colour as #rrggbb. One that is too strong for a screen becomes weaker, and keeps its lightness and hue. */
export type Show = (seen: Seen) => string;

/** The strongest colour that a screen can show at this lightness and hue. */
export type StrongestAt = (lightness: number, hue: number) => number;

/** Works out a colour of the style: a shade of a paint, or one that is written out. Always gives #rrggbb. */
export type ColourOf = (colour: Colour, box: PaintBox) => string;

/** Whose eyes. About 8 in 100 men see red and green poorly. `without blue` is very rare, and `in grey` shows only light and dark. */
export type Eye = 'everyone' | 'without red' | 'without green' | 'without blue' | 'in grey';

/** What such an eye sees, for somebody who does not know the difference. */
export type SeenBy = (colour: string, eye: Eye) => string;

/** The same for a whole picture, as three rows of three that turn light into light. Undefined for `without blue`, which needs more than that. */
export type FilterFor = (eye: Eye) => readonly number[] | undefined;

/** How different two colours look: 0 is the same, 2 is just visible, and black and white differ by 100. */
export type DifferenceOf = (one: string, other: string, eye: Eye) => number;

export interface Together {
  /** Must all be told apart. */
  readonly colours: readonly string[];
  /** What they may not disappear on, such as the ground. */
  readonly on: readonly string[];
}

/** Two colours that somebody can mix up. */
export interface Confusion {
  /** Places in the list of `colours`, followed by those of `on`. */
  readonly one: number;
  readonly other: number;
  /** Who has the most trouble with them, and how different they look to them. */
  readonly eye: Eye;
  readonly difference: number;
}

/** The pairs that are too alike for somebody, the worst first. */
export type ConfusionsIn = (together: Together) => readonly Confusion[];

/**
 * The same colours in the same order, changed as little as possible until nobody mixes them up. What is `on` stays as it is.
 * If light or a filter change what the screen shows of these colours, `shown` says how. What they are `on` is given as it is shown.
 */
export type SetApart = (together: Together, shown?: (colour: string) => string) => readonly string[];

/** A colour that fills part of a picture. */
export interface Part {
  readonly colour: string;
  /** From 0 to 1. */
  readonly share: number;
}

/** The main colours of a picture, the largest first. Small but striking colours count too. Takes red, green, blue and opacity per pixel, from 0 to 255. */
export type SortPicture = (pixels: ArrayLike<number>, count: number) => readonly Part[];

/** All colours of a game, as the screen shows them. */
export interface Palette {
  /** What fills most of the picture, such as grass and earth. */
  readonly areas: readonly string[];
  /** What things are made of. */
  readonly paints: readonly string[];
  readonly teams: readonly string[];
}

/** One rule of a good palette, and how this one does. */
export interface Finding {
  /**
   * `teams apart`: the smallest difference between teams, or from a team to an area, for the eye with the most trouble.
   * `teams strongest`: how many times stronger the weakest team is than the strongest area.
   * `light and dark`: how much lightness lies between the darkest and the lightest colour.
   * `few hues`: how many hues the areas and paints have together. Greys and what is nearly black have none.
   */
  readonly rule: 'teams apart' | 'teams strongest' | 'light and dark' | 'few hues';
  readonly value: number;
  /** The least that passes, or for `few hues` the most. */
  readonly limit: number;
  readonly passes: boolean;
}

export type ReviewPalette = (palette: Palette) => readonly Finding[];
