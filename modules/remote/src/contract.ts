import type { Orbit } from '@barington/orbit';
import type { Poser } from '@barington/poser';

export interface RemoteDeps {
  readonly parent: HTMLElement;
  /** Names of the movements, each gets a button. */
  readonly movements: readonly string[];
  readonly play: Poser['play'];
  readonly look: Orbit['look'];
  /** Shows the model from before the latest change, or the newest one. */
  readonly before: (shown: boolean) => void;
}

/** What the buttons should say. */
export interface RemoteState {
  readonly movement: string;
  readonly moment: number;
  readonly pace: number;
  /** Whether the model from before is shown. */
  readonly before: boolean;
  /** Whether there is one. */
  readonly changed: boolean;
}

/** Buttons to choose a movement, to stop it anywhere, to look from all sides, and to compare with before. */
export interface Remote {
  /** Call after every picture. */
  show(state: RemoteState): void;
  dispose(): void;
}
