export interface HudDeps {
  /** Shows the text to the player. */
  readonly write: (text: string) => void;
}

export interface FrameStats {
  /** Time since the previous frame. */
  readonly frameMs: number;
  /** Time our own code took. */
  readonly workMs: number;
  readonly units: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

export interface Hud {
  /** Call once per frame. Writes a summary twice per second. */
  record(frame: FrameStats): void;
}
