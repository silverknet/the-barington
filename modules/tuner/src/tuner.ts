import type { ChoiceControl, ColourControl, ControlGroup, NumberControl, SwitchControl, Tuner, TunerDeps } from './contract.ts';
import { addCurve } from './curve.ts';
import { ROW, rounded, type Field, type Place } from './field.ts';

/** Where the choices are remembered. */
const KEY = 'look';
const PANEL = 'position:fixed;top:12px;right:12px;width:240px;max-height:calc(100vh - 44px);overflow:auto;padding:10px 12px;border-radius:6px;background:#000a;color:#fff;font:12px/1.5 ui-monospace,monospace';
const LIST = 'max-width:130px;padding:2px;border:0;border-radius:4px;background:#333;color:#fff;font:inherit;cursor:pointer';
const BUTTON = 'flex:1;padding:5px;border:0;border-radius:4px;background:#fff2;color:#fff;font:inherit;cursor:pointer';
/** Milliseconds that a button says it is done. */
const THANKS = 1200;

/** What was remembered, if it is a colour. */
const colourIn = (kept: unknown) => typeof kept === 'string' && /^#[0-9a-f]{6}$/.test(kept) ? kept : undefined;

/** Everything that was remembered, by label. */
function memoryOf(text: string | null): ReadonlyMap<string, unknown> {
  try {
    const kept: unknown = JSON.parse(text ?? '');
    return new Map<string, unknown>(typeof kept === 'object' && kept !== null ? Object.entries(kept) : []);
  } catch {
    return new Map<string, unknown>();
  }
}

/** Calls back after a double click on the name in a row, and not on the control next to it. */
const onName = (row: HTMLElement, back: () => void) => row.addEventListener('dblclick', ({ target }) => { if (target === row) back(); });

function addColour({ label, value, change }: ColourControl, { add, into, remember }: Place): Field {
  const row = add(into, 'label', ROW, label), input = add(row, 'input', 'width:52px;height:22px;padding:0;border:0;background:none;cursor:pointer');
  input.type = 'color';
  input.value = value;
  const set = (wanted: string) => { input.value = wanted; change(wanted); };
  input.addEventListener('input', () => { change(input.value); remember(); });
  onName(row, () => { set(value); remember(); });
  return { label, value: () => input.value, restore: (kept) => { const wanted = colourIn(kept); if (wanted && wanted !== value) set(wanted); }, reset: () => set(value) };
}

function addNumber({ label, value, least, most, change }: NumberControl, { add, into, remember }: Place): Field {
  const row = add(into, 'label', ROW, label), shown = add(row, 'output', '', String(value)), input = add(row, 'input', 'grid-column:1/3;width:100%;margin:0;cursor:pointer');
  let now = value;
  input.type = 'range';
  input.step = 'any';
  input.min = String(least);
  input.max = String(most);
  input.value = String(value);
  const tell = (wanted: number) => { now = wanted; shown.value = String(wanted); change(wanted); };
  const set = (wanted: number) => { input.value = String(wanted); tell(wanted); };
  input.addEventListener('input', () => { tell(rounded(input.valueAsNumber)); remember(); });
  onName(row, () => { set(value); remember(); });
  return { label, value: () => now, restore: (kept) => { if (typeof kept === 'number' && kept >= least && kept <= most && kept !== value) set(kept); }, reset: () => set(value) };
}

function addSwitch({ label, value, change }: SwitchControl, { add, into, remember }: Place): Field {
  const row = add(into, 'label', `${ROW};cursor:pointer`, label), input = add(row, 'input', 'width:16px;height:16px;margin:0;cursor:pointer');
  input.type = 'checkbox';
  input.checked = value;
  const set = (wanted: boolean) => { input.checked = wanted; change(wanted); };
  input.addEventListener('input', () => { change(input.checked); remember(); });
  onName(row, () => { set(value); remember(); });
  return { label, value: () => input.checked, restore: (kept) => { if (typeof kept === 'boolean' && kept !== value) set(kept); }, reset: () => set(value) };
}

function addChoice({ label, value, options, change }: ChoiceControl, { add, into, remember }: Place): Field {
  const row = add(into, 'label', ROW, label), list = add(row, 'select', LIST);
  for (const option of options) add(list, 'option', '', option).value = option;
  list.value = value;
  const set = (wanted: string) => { list.value = wanted; change(wanted); };
  list.addEventListener('input', () => { change(list.value); remember(); });
  onName(row, () => { set(value); remember(); });
  return { label, value: () => list.value, restore: (kept) => { if (typeof kept === 'string' && options.includes(kept) && kept !== value) set(kept); }, reset: () => set(value) };
}

function addControl(control: ControlGroup['controls'][number], place: Place): Field {
  switch (control.kind) {
    case 'colour': return addColour(control, place);
    case 'number': return addNumber(control, place);
    case 'switch': return addSwitch(control, place);
    case 'choice': return addChoice(control, place);
    case 'curve': return addCurve(control, place);
  }
}

/** A value as the player reads it. The points of a curve are separated by spaces. */
const textOf = (value: ReturnType<Field['value']>) => typeof value === 'object' ? value.join(' ') : String(value);

export function createTuner({ parent, storage, copy, groups }: TunerDeps): Tuner {
  const page = parent.ownerDocument;
  const add: Place['add'] = (to, name, style, text = '') => {
    const element = page.createElement(name);
    element.style.cssText = style;
    element.textContent = text;
    return to.appendChild(element);
  };
  const panel = add(parent, 'details', PANEL);
  panel.open = true;
  add(panel, 'summary', 'cursor:pointer', 'Look');

  const fields: Field[] = [];
  const remember = () => storage.setItem(KEY, JSON.stringify(Object.fromEntries(fields.map((field) => [field.label, field.value()]))));

  for (const { title, folded, controls } of groups) {
    const group = add(panel, 'details', 'margin-top:12px');
    group.open = !folded;
    add(group, 'summary', 'opacity:.6;cursor:pointer', title);
    for (const control of controls) fields.push(addControl(control, { add, into: group, remember }));
  }

  const buttons = add(panel, 'div', 'display:flex;gap:8px;margin-top:14px'), copies = add(buttons, 'button', BUTTON, 'Copy'), resets = add(buttons, 'button', BUTTON, 'Reset');
  copies.addEventListener('click', () => {
    copy(fields.map(({ label, value }) => `${label}: ${textOf(value())}`).join('\n'));
    copies.textContent = 'Copied';
    setTimeout(() => { copies.textContent = 'Copy'; }, THANKS);
  });
  resets.addEventListener('click', () => {
    for (const field of fields) field.reset();
    storage.removeItem(KEY);
  });

  const memory = memoryOf(storage.getItem(KEY));
  for (const field of fields) field.restore(memory.get(field.label));

  return { dispose() { panel.remove(); } };
}
