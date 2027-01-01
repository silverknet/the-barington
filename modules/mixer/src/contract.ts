import type { Materials } from '@barington/materials';
import type { PaintBox, Palette, Style } from '@barington/style';

/** Every colour that can be mixed here. */
export interface Mix {
  readonly palette: Palette;
  readonly paintBox: PaintBox;
}

export interface MixerDeps {
  /** Where the panel goes. */
  readonly parent: HTMLElement;
  /** What is seen through other eyes when the player asks for it. The panel may be a part of it. */
  readonly view: HTMLElement;
  /** Remembers the choices until the next visit. */
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** Gets the mix as it is written in a style file, when the player wants to take it along. */
  readonly copy: (text: string) => void;
  /** The mix to begin with, and the light and the filter that decide what the screen shows of it. */
  readonly style: Style;
  /** How squarely the sun shines on flat ground, from 0 to 1. */
  readonly sunOnGround: number;
  /** Which shades are in use, to show them where they belong. */
  readonly materials: Materials;
  /** Called at every change, also while the player drags, and once at the start if choices were remembered. */
  readonly change: (mix: Mix) => void;
}

/**
 * A panel to choose the colours of a game together. It shows every paint with its shades, as painted and as the game shows them, and reviews the whole palette.
 * A colour can be chosen as paint or as what the screen should show, and taken from a picture.
 */
export interface Mixer {
  readonly mix: Mix;
  dispose(): void;
}
