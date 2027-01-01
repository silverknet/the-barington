import type { CurvePoint } from '@barington/style';

export const ROW = 'display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center;margin-top:6px';

/** A control on the page. */
export interface Field {
  readonly label: string;
  value(): string | number | boolean | readonly CurvePoint[];
  /** Takes over a remembered value and tells about it, if it makes sense. */
  restore(value: unknown): void;
  /** Goes back to the value it began with, and tells about it. */
  reset(): void;
}

/** What every kind of control needs to put itself on the page. */
export interface Place {
  /** Adds an element with a style and a text. */
  add<Name extends keyof HTMLElementTagNameMap>(to: HTMLElement, name: Name, style: string, text?: string): HTMLElementTagNameMap[Name];
  readonly into: HTMLElement;
  /** Call after the player changes something. */
  readonly remember: () => void;
}

/** No more digits than anyone can see. */
export const rounded = (value: number) => Number(value.toFixed(3));
