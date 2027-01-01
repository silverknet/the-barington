import { addElement } from '@barington/elements';
import type { Remote, RemoteDeps } from './contract.ts';

/** Where to look from. The last one is as steep as in the battle, and far enough away to see the simpler versions of a model. */
const SIDES = [
  { name: 'Front', view: { turn: 0, height: 8, metres: 5.4, aim: 1.2 } },
  { name: 'Side', view: { turn: 90, height: 8, metres: 5.4, aim: 1.2 } },
  { name: 'Back', view: { turn: 180, height: 8, metres: 5.4, aim: 1.2 } },
  { name: 'Head', view: { turn: 25, height: 6, metres: 1.9, aim: 1.7 } },
  { name: 'In battle', view: { turn: 30, height: 37, metres: 30, aim: 1 } },
] as const;
const PACES = [{ name: 'Usual speed', pace: 1 }, { name: 'Half speed', pace: 0.5 }, { name: 'Quarter speed', pace: 0.25 }, { name: 'Tenth speed', pace: 0.1 }] as const;

const ROW = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
const CONTROL = 'padding:5px 9px;border:0;border-radius:4px;color:#fff;font:inherit;cursor:pointer;';
const QUIET = '#ffffff22';
const MARKED = '#8fc06a';

export function createRemote({ parent, movements, play, look, before }: RemoteDeps): Remote {
  const page = parent.ownerDocument, box = addElement(parent, 'div', 'display:flex;flex-direction:column;gap:8px;');
  /** Colours a button. Those that are pressed or not also say so to screen readers. */
  const mark = (button: HTMLButtonElement, on: boolean) => {
    button.ariaPressed = String(on);
    button.style.background = on ? MARKED : QUIET;
    button.style.color = on ? '#1b1f24' : '#fff';
  };
  const addButton = (row: HTMLElement, name: string, press: () => void) => {
    const button = addElement(row, 'button', `${CONTROL}background:${QUIET};`, name);
    button.type = 'button';
    // Without the focus, the space bar is free to stop and go on.
    button.addEventListener('click', () => { button.blur(); press(); });
    return button;
  };

  const names = addElement(box, 'div', ROW), time = addElement(box, 'div', ROW), sides = addElement(box, 'div', ROW);
  const choices = movements.map((movement) => ({ movement, button: addButton(names, movement, () => play({ movement })) }));

  let pace = 1, usual = 1, shown = false, changed = false;
  const toggle = () => play({ pace: pace === 0 ? usual : 0 });
  const stop = addButton(time, 'Stop', toggle);
  stop.style.minWidth = '52px';
  stop.title = 'Space bar';
  const slider = addElement(time, 'input', 'flex:1;min-width:120px;accent-color:#8fc06a;');
  slider.type = 'range';
  slider.max = '1';
  slider.step = 'any';
  slider.ariaLabel = 'Moment';
  slider.addEventListener('input', () => play({ moment: Number(slider.value), pace: 0 }));
  const speed = addElement(time, 'select', `${CONTROL}background:#3a4149;`);
  speed.ariaLabel = 'Speed';
  for (const { name, pace: value } of PACES) addElement(speed, 'option', '', name).value = String(value);
  speed.addEventListener('change', () => { speed.blur(); play({ pace: Number(speed.value) }); });

  for (const { name, view } of SIDES) addButton(sides, name, () => look(view));
  const compare = () => { if (changed) before(!shown); };
  const old = addButton(sides, 'Before', compare);
  old.title = 'Compare with the knight before the latest change: key B';

  const press = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof Element && event.target.closest('textarea, select, input:not([type=range])'))) return;
    if (event.key === ' ') { event.preventDefault(); toggle(); }
    if (event.key === 'b') compare();
  };
  page.addEventListener('keydown', press);

  return {
    show(state) {
      for (const { movement, button } of choices) if ((button.ariaPressed === 'true') !== (movement === state.movement) || !button.ariaPressed) mark(button, movement === state.movement);
      if (state.pace !== 0) usual = state.pace;
      pace = state.pace;
      const word = pace === 0 ? 'Play' : 'Stop';
      if (stop.textContent !== word) stop.textContent = word;
      if (page.activeElement !== slider || pace !== 0) slider.value = String(state.moment);
      if (page.activeElement !== speed) speed.value = String(usual);
      if (shown !== state.before || changed !== state.changed || !old.ariaPressed) {
        ({ before: shown, changed } = state);
        mark(old, shown);
        old.disabled = !changed;
        old.style.opacity = changed ? '1' : '0.4';
      }
    },

    dispose() {
      page.removeEventListener('keydown', press);
      box.remove();
    },
  };
}
