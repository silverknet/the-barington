import { sortPicture } from '@barington/colour';
import { addElement } from '@barington/elements';
import { CHIP, FIELD, QUIET } from './page.ts';

/** How many colours are taken from a picture, and how wide it is when we look at it. */
const COLOURS = 8;
const WIDEST = 480;

/** Takes colours from a picture, such as a screenshot of a game to learn from: its main colours, or any spot in it. */
export function addPicture(to: HTMLElement, panel: HTMLElement, pick: (colour: string) => void): void {
  const input = addElement(to, 'input', `${FIELD};width:100%;box-sizing:border-box`);
  input.type = 'file';
  input.accept = 'image/*';
  input.setAttribute('aria-label', 'Picture');
  const note = addElement(to, 'p', `margin:6px 0;${QUIET}`, 'Choose a picture or drop one here. Then click a colour, or a spot in the picture, to use it for what is chosen above.');
  const strip = addElement(to, 'div', 'display:flex;gap:2px;height:34px'), shown = addElement(to, 'canvas', 'display:none;width:100%;margin-top:6px;border-radius:4px;cursor:crosshair');
  strip.hidden = true;
  const pen = shown.getContext('2d', { willReadFrequently: true });
  const written = (pixel: ArrayLike<number>) => `#${[pixel[0], pixel[1], pixel[2]].map((part) => part.toString(16).padStart(2, '0')).join('')}`;

  const open = async (file: File | undefined) => {
    if (!file || !pen) return;
    try {
      const picture = await createImageBitmap(file), smaller = Math.min(1, WIDEST / picture.width);
      shown.width = Math.round(picture.width * smaller);
      shown.height = Math.max(1, Math.round(picture.height * smaller));
      pen.drawImage(picture, 0, 0, shown.width, shown.height);
      picture.close();
    } catch {
      note.textContent = 'This file could not be read as a picture.';
      return;
    }
    strip.replaceChildren();
    for (const { colour, share } of sortPicture(pen.getImageData(0, 0, shown.width, shown.height).data, COLOURS)) {
      const chip = addElement(strip, 'button', `${CHIP};flex:${Math.max(share, 0.04)} 1 0;background:${colour}`);
      chip.title = `${colour}, ${Math.round(share * 100)}%`;
      chip.setAttribute('aria-label', `from the picture ${colour}`);
      chip.addEventListener('click', () => pick(colour));
    }
    strip.hidden = false;
    shown.style.display = 'block';
  };
  input.addEventListener('change', () => { void open(input.files?.[0]); });
  shown.addEventListener('click', ({ offsetX, offsetY }) => {
    if (pen) pick(written(pen.getImageData(Math.floor(offsetX / shown.clientWidth * shown.width), Math.floor(offsetY / shown.clientHeight * shown.height), 1, 1).data));
  });
  panel.addEventListener('dragover', (event) => event.preventDefault());
  panel.addEventListener('drop', (event) => { event.preventDefault(); void open(event.dataTransfer?.files[0]); });
}
