import type { PosesView } from '@barington/animator';
import type { Clip } from '@barington/rig';

export interface PoserDeps {
  /** The movements of the model. There is at least one. */
  readonly clips: readonly Clip[];
}

/** What to change. Everything that is left out stays as it is. */
export interface PlayCommand {
  /** Begins this movement. A name that the model lacks changes nothing. */
  readonly movement?: string;
  /** Jumps to this moment: 0 is the beginning, 1 the end. */
  readonly moment?: number;
  /** How many times as fast as usual. 0 stands still. */
  readonly pace?: number;
}

/** Shows one unit in any moment of any movement, to look at it in peace. Every movement begins again after its end. */
export interface Poser {
  readonly movement: string;
  /** From 0 to 1. */
  readonly moment: number;
  readonly pace: number;
  /** The pose of that one unit, which has number 0. */
  readonly poses: PosesView;
  play(command: PlayCommand): void;
  /** Goes on with the movements of another model, in the same movement and moment. */
  use(clips: PoserDeps['clips']): void;
  /** Advances time by dt seconds. */
  step(dt: number): void;
}
