import { colourIn, lightOf, see, show, strongestAt, type Seen } from '@barington/colour';
import { addElement } from '@barington/elements';
import { FIELD } from './page.ts';

/** The strongest colour that fits in the field, and the size of the field in points. */
const STRONGEST = 0.33;
const WIDE = 160;
const HIGH = 72;
/** Steps of colour along a slider. */
const STOPS = 12;

export interface Picker {
  /** Shows a colour, without telling anybody. `others` are dots that show where the rest of the palette is. */
  show(colour: string, others: readonly string[]): void;
}

/** Chooses a colour by how our eyes judge it: a field of lightness and strength for one hue, and a slider for each of the three. */
export function addPicker(to: HTMLElement, pick: (colour: string) => void): Picker {
  let now: Seen = { lightness: 0.5, strength: 0, hue: 0 }, written = '', dots: readonly string[] = [];
  const box = addElement(to, 'div', 'position:relative;height:190px;border-radius:4px;overflow:hidden;cursor:crosshair;touch-action:none');
  const field = addElement(box, 'canvas', 'position:absolute;inset:0;width:100%;height:100%');
  field.width = WIDE;
  field.height = HIGH;
  const pen = field.getContext('2d'), marks = addElement(box, 'div', 'position:absolute;inset:0;pointer-events:none');

  let painted = -1;
  /** Every colour of one hue that a screen can show: light ones above, strong ones to the right. */
  const paintField = () => {
    if (!pen || painted === now.hue) return;
    painted = now.hue;
    const picture = pen.createImageData(WIDE, HIGH), edges = Array.from({ length: HIGH + 1 }, (_, row) => strongestAt(1 - Math.min(1, row / (HIGH - 1)), now.hue));
    for (let row = 0; row < HIGH; row++) {
      const lightness = 1 - row / (HIGH - 1), edge = edges[row], slope = Math.hypot(1, (edges[row + 1] - edge) / STRONGEST * (WIDE - 1));
      for (let column = 0; column < WIDE; column++) {
        const strength = column / (WIDE - 1) * STRONGEST, i = (row * WIDE + column) * 4, inside = (edge - strength) / STRONGEST * (WIDE - 1) / slope + 0.5;
        if (inside <= 0) continue;
        const colour = show({ lightness, strength: Math.min(strength, edge), hue: now.hue });
        for (let part = 0; part < 3; part++) picture.data[i + part] = parseInt(colour.slice(1 + part * 2, 3 + part * 2), 16);
        // The edge fades out, so that it looks smooth.
        picture.data[i + 3] = Math.min(1, inside) * 255;
      }
    }
    pen.putImageData(picture, 0, 0);
  };
  const addMark = ({ lightness, strength }: Seen, size: number, style: string) =>
    addElement(marks, 'i', `position:absolute;left:${Math.min(1, strength / STRONGEST) * 100}%;top:${(1 - lightness) * 100}%;width:${size}px;height:${size}px;margin:${-size / 2}px;border-radius:50%;box-sizing:border-box;${style}`);

  const change = (next: Seen) => {
    now = next;
    const colour = show(now);
    written = colour;
    draw();
    pick(colour);
  };
  const drag = (event: PointerEvent) => {
    const { left, top, width, height } = box.getBoundingClientRect(), share = (value: number) => Math.min(1, Math.max(0, value));
    const lightness = 1 - share((event.clientY - top) / height);
    change({ ...now, lightness, strength: Math.min(strongestAt(lightness, now.hue), share((event.clientX - left) / width) * STRONGEST) });
  };
  box.addEventListener('pointerdown', (event) => { box.setPointerCapture(event.pointerId); drag(event); });
  box.addEventListener('pointermove', (event) => { if (box.hasPointerCapture(event.pointerId)) drag(event); });

  const sliders = ([
    ['Hue', 360, 'hue'], ['Lightness', 1, 'lightness'], ['Strength', STRONGEST, 'strength'],
  ] as const).map(([name, most, part]) => {
    const row = addElement(to, 'label', 'display:grid;grid-template-columns:76px 1fr 44px;gap:8px;align-items:center;margin-top:8px', name);
    const input = addElement(row, 'input', 'width:100%;height:14px;margin:0;border-radius:7px;appearance:none;-webkit-appearance:none;cursor:pointer'), shown = addElement(row, 'output', 'text-align:right');
    input.type = 'range';
    input.setAttribute('aria-label', name);
    input.min = '0';
    input.max = String(most);
    input.step = 'any';
    input.addEventListener('input', () => change({ ...now, [part]: input.valueAsNumber }));
    return { input, shown, most, part };
  });

  const draw = () => {
    paintField();
    marks.replaceChildren();
    for (const dot of dots) addMark(see(dot), 9, `background:${dot};border:1px solid #fff9`);
    addMark({ ...now, strength: see(written || '#000000').strength }, 16, `border:2px solid ${now.lightness > 0.6 ? '#000' : '#fff'};background:${written}`);
    for (const { input, shown, most, part } of sliders) {
      input.value = String(now[part]);
      shown.value = now[part].toFixed(part === 'hue' ? 0 : 2);
      // Each slider shows what it would do. For hues, a middling colour is clearer than the one that was picked.
      const stops = Array.from({ length: STOPS + 1 }, (_, i) => show({ ...(part === 'hue' ? { lightness: 0.65, strength: 0.13 } : now), hue: now.hue, [part]: i / STOPS * most }));
      input.style.background = `linear-gradient(to right, ${stops.join()})`;
    }
  };

  return {
    show(colour, others) {
      dots = others;
      if (colour !== written) {
        const seen = see(colour);
        // Grey has no hue, so the last one stays.
        now = seen.strength < 0.002 ? { ...seen, hue: now.hue } : seen;
        written = colour;
      }
      draw();
    },
  };
}

/** Black or white, whichever is easier to read on this colour. */
export const textOn = (colour: string) => { const [r, g, b] = lightOf(colour); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#000' : '#fff'; };

/** A field for a colour that is written as #rrggbb. Anything else is ignored. */
export function addWritten(to: HTMLElement, pick: (colour: string) => void): HTMLInputElement {
  const input = addElement(to, 'input', `${FIELD};width:84px`);
  input.setAttribute('aria-label', 'Written as');
  input.spellcheck = false;
  input.addEventListener('input', () => {
    const colour = colourIn(input.value.trim());
    if (colour) pick(colour);
  });
  return input;
}
