import type { ColourControl, NumberControl, SwitchControl, Tuner, TunerDeps } from './contract.ts';

/** Where the choices are remembered. */
const KEY = 'look';
const PANEL = 'position:fixed;top:12px;right:12px;width:230px;max-height:calc(100vh - 44px);overflow:auto;padding:10px 12px;border-radius:6px;background:#000a;color:#fff;font:12px/1.5 ui-monospace,monospace';
const ROW = 'display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center;margin-top:6px';
const BUTTON = 'flex:1;padding:5px;border:0;border-radius:4px;background:#fff2;color:#fff;font:inherit;cursor:pointer';
/** Milliseconds that a button says it is done. */
const THANKS = 1200;

/** A control on the page. */
interface Field {
  readonly label: string;
  value(): string | number | boolean;
  /** Takes over a remembered value and tells about it, if it makes sense. */
  restore(value: unknown): void;
  /** Goes back to the value it began with, and tells about it. */
  reset(): void;
}

/** What was remembered, if it is a colour. */
const colourIn = (kept: unknown) => typeof kept === 'string' && /^#[0-9a-f]{6}$/.test(kept) ? kept : undefined;
const rounded = (value: number) => Number(value.toFixed(3));

/** Everything that was remembered, by label. */
function memoryOf(text: string | null): ReadonlyMap<string, unknown> {
  try {
    const kept: unknown = JSON.parse(text ?? '');
    return new Map<string, unknown>(typeof kept === 'object' && kept !== null ? Object.entries(kept) : []);
  } catch {
    return new Map<string, unknown>();
  }
}

export function createTuner({ parent, storage, copy, groups }: TunerDeps): Tuner {
  const page = parent.ownerDocument;
  const add = <Name extends keyof HTMLElementTagNameMap>(to: HTMLElement, name: Name, style: string, text = ''): HTMLElementTagNameMap[Name] => {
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

  const addColour = ({ label, value, change }: ColourControl): Field => {
    const row = add(panel, 'label', ROW, label), input = add(row, 'input', 'width:52px;height:22px;padding:0;border:0;background:none;cursor:pointer');
    input.type = 'color';
    input.value = value;
    const set = (wanted: string) => { input.value = wanted; change(wanted); };
    input.addEventListener('input', () => { change(input.value); remember(); });
    return { label, value: () => input.value, restore: (kept) => { const wanted = colourIn(kept); if (wanted && wanted !== value) set(wanted); }, reset: () => set(value) };
  };

  const addNumber = ({ label, value, least, most, change }: NumberControl): Field => {
    const row = add(panel, 'label', ROW, label), shown = add(row, 'output', '', String(value)), input = add(row, 'input', 'grid-column:1/3;width:100%;margin:0;cursor:pointer');
    let now = value;
    input.type = 'range';
    input.step = 'any';
    input.min = String(least);
    input.max = String(most);
    input.value = String(value);
    const tell = (wanted: number) => { now = wanted; shown.value = String(wanted); change(wanted); };
    const set = (wanted: number) => { input.value = String(wanted); tell(wanted); };
    input.addEventListener('input', () => { tell(rounded(input.valueAsNumber)); remember(); });
    return { label, value: () => now, restore: (kept) => { if (typeof kept === 'number' && kept >= least && kept <= most && kept !== value) set(kept); }, reset: () => set(value) };
  };

  const addSwitch = ({ label, value, change }: SwitchControl): Field => {
    const row = add(panel, 'label', `${ROW};cursor:pointer`, label), input = add(row, 'input', 'width:16px;height:16px;margin:0;cursor:pointer');
    input.type = 'checkbox';
    input.checked = value;
    const set = (wanted: boolean) => { input.checked = wanted; change(wanted); };
    input.addEventListener('input', () => { change(input.checked); remember(); });
    return { label, value: () => input.checked, restore: (kept) => { if (typeof kept === 'boolean' && kept !== value) set(kept); }, reset: () => set(value) };
  };

  const addControl = (control: ColourControl | NumberControl | SwitchControl): Field => {
    switch (control.kind) {
      case 'colour': return addColour(control);
      case 'number': return addNumber(control);
      case 'switch': return addSwitch(control);
    }
  };

  for (const { title, controls } of groups) {
    add(panel, 'div', 'margin-top:12px;opacity:.6', title);
    for (const control of controls) fields.push(addControl(control));
  }

  const buttons = add(panel, 'div', 'display:flex;gap:8px;margin-top:14px'), copies = add(buttons, 'button', BUTTON, 'Copy'), resets = add(buttons, 'button', BUTTON, 'Reset');
  copies.addEventListener('click', () => {
    copy(fields.map(({ label, value }) => `${label}: ${value()}`).join('\n'));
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
