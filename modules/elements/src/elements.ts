import type { AddElement, SayFor } from './contract.ts';

/** Milliseconds that a button says something else. */
const MOMENT = 1200;

export const addElement: AddElement = (to, name, style, text = '') => {
  const element = to.ownerDocument.createElement(name);
  element.style.cssText = style;
  element.textContent = text;
  return to.appendChild(element);
};

export const sayFor: SayFor = (button, text) => {
  const own = button.textContent;
  // Pressed again before its own text is back, it must not take the other one for its own.
  if (own === text) return;
  button.textContent = text;
  setTimeout(() => { button.textContent = own; }, MOMENT);
};
