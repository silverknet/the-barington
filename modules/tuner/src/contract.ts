/** What every control has. */
export interface Labelled {
  /** What the player reads. No two controls share one. */
  readonly label: string;
}

/** Picks a colour, written as #rrggbb. */
export interface ColourControl extends Labelled {
  readonly kind: 'colour';
  readonly value: string;
  /** Called at every change. */
  readonly change: (value: string) => void;
}

/** A slider. */
export interface NumberControl extends Labelled {
  readonly kind: 'number';
  readonly value: number;
  readonly least: number;
  readonly most: number;
  /** Called at every change, also while the slider moves. */
  readonly change: (value: number) => void;
}

/** A box to tick. */
export interface SwitchControl extends Labelled {
  readonly kind: 'switch';
  readonly value: boolean;
  /** Called at every change. */
  readonly change: (value: boolean) => void;
}

export interface ControlGroup {
  readonly title: string;
  readonly controls: readonly (ColourControl | NumberControl | SwitchControl)[];
}

export interface TunerDeps {
  /** Where the panel goes. */
  readonly parent: HTMLElement;
  /** Remembers the choices until the next visit. */
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** Gets every choice as text, one per line, when the player wants to take them along. */
  readonly copy: (text: string) => void;
  readonly groups: readonly ControlGroup[];
}

/** A panel with colours and sliders, to find the right values by eye. Remembered choices are applied at once. */
export interface Tuner {
  dispose(): void;
}
