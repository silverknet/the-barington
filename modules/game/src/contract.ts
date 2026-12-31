import type { HudDeps } from '@barington/hud';
import type { Screen } from '@barington/screen';

export interface GameDeps {
  readonly screen: Screen;
  readonly write: HudDeps['write'];
  readonly unitCount: number;
}

export interface Game {
  /** Simulates and draws up to this moment, in milliseconds. Call once per frame. */
  frame(now: number): void;
  dispose(): void;
}
