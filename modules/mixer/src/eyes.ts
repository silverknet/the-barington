import { filterFor, type Eye } from '@barington/colour';
import { addElement } from '@barington/elements';
import { FIELD } from './page.ts';

/** Whose eyes a whole page can be seen with. */
const CHOICES: readonly Eye[] = Object.freeze(['everyone', 'without green', 'without red', 'in grey']);
const NAME = 'eyes';
const SVG = 'http://www.w3.org/2000/svg';

/** A list to see everything through other eyes. Returns what to do at the end. */
export function addEyes(to: HTMLElement, view: HTMLElement): () => void {
  const page = to.ownerDocument, label = addElement(to, 'label', '', 'Seen by '), list = addElement(label, 'select', FIELD);
  list.setAttribute('aria-label', 'Seen by');
  for (const eye of CHOICES) addElement(list, 'option', '', eye).value = eye;

  const drawing = to.appendChild(page.createElementNS(SVG, 'svg')), filter = drawing.appendChild(page.createElementNS(SVG, 'filter')), matrix = filter.appendChild(page.createElementNS(SVG, 'feColorMatrix'));
  drawing.setAttribute('style', 'position:absolute;width:0;height:0');
  filter.id = NAME;
  // Eyes add up light, so this must not work on the numbers that a screen gets.
  filter.setAttribute('color-interpolation-filters', 'linearRGB');
  const clear = () => { view.style.filter = ''; };
  list.addEventListener('change', () => {
    const eye = CHOICES.find((one) => one === list.value), rows = eye && filterFor(eye);
    if (!rows || eye === 'everyone') return clear();
    matrix.setAttribute('values', [0, 3, 6].map((row) => `${rows.slice(row, row + 3).join(' ')} 0 0`).join(' ') + ' 0 0 0 1 0');
    view.style.filter = `url(#${NAME})`;
  });
  return clear;
}
