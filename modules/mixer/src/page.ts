import { addElement } from '@barington/elements';

/** One look for the whole panel. Greys without any colour, so that they do not change how the colours next to them look. */
export const PANEL = 'box-sizing:border-box;height:100%;overflow:auto;padding:14px 16px;background:#2b2b2b;color:#e6e6e6;color-scheme:dark;accent-color:#f0f0f0;font:12px/1.5 ui-monospace,monospace';
export const BUTTON = 'padding:5px 9px;border:0;border-radius:4px;background:#4a4a4a;color:#fff;font:inherit;white-space:nowrap;cursor:pointer';
export const IDLE = '#4a4a4a';
export const PRESSED = '#808080';
export const FIELD = 'padding:4px 6px;border:0;border-radius:4px;background:#3c3c3c;color:#fff;font:inherit';
export const QUIET = 'color:#a8a8a8';
/** A button that is nothing but a colour. */
export const CHIP = 'padding:0;border:0;border-radius:3px;cursor:pointer;outline-offset:2px';

export function addButton(to: HTMLElement, text: string, press: () => void): HTMLButtonElement {
  const button = addElement(to, 'button', BUTTON, text);
  button.type = 'button';
  button.addEventListener('click', press);
  return button;
}

/** A part of the panel with a title, and a place for what is in it. */
export function addPart(to: HTMLElement, title: string): HTMLElement {
  const part = addElement(to, 'section', 'margin-top:18px');
  addElement(part, 'h2', `margin:0 0 6px;font:inherit;${QUIET}`, title);
  return addElement(part, 'div', '');
}
