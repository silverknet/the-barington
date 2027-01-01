import type { Colours, Light } from '@barington/style';

/** Where a painted thing is. It is matte and faces up, like the ground. */
export interface Circumstances {
  readonly light: Light;
  /** How squarely the sun shines on it: 1 is straight on, and 0 is in the shade. */
  readonly sun: number;
  /** What happens to all colours of the finished picture. Undefined leaves them as they are. */
  readonly colours: Colours | undefined;
}

/** What the screen shows of this paint. Both are written as #rrggbb. Glow, fog and dark corners do not count. */
export type AppearanceOf = (paint: string, circumstances: Circumstances) => string;

export interface Found {
  /** Written as #rrggbb. */
  readonly paint: string;
  /** How different it still looks from what was wanted. 0 is the same and 2 is just visible. More means that no paint can look like that here. */
  readonly difference: number;
}

/** The paint that looks like this on the screen, or comes closest to it. */
export type PaintFor = (wanted: string, circumstances: Circumstances) => Found;
