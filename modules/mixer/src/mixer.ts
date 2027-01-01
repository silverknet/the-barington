import { appearanceOf, paintFor, type Circumstances } from '@barington/appearance';
import { confusionsIn, setApart, type Palette } from '@barington/colour';
import { addElement, sayFor } from '@barington/elements';
import type { Mix, Mixer, MixerDeps } from './contract.ts';
import { addEyes } from './eyes.ts';
import { entriesOf, mixFrom, mixOf, textOf, type Entry } from './mix.ts';
import { addButton, addPart, BUTTON, IDLE, PANEL, PRESSED } from './page.ts';
import { addPicker, addWritten, textOn } from './picker.ts';
import { addPicture } from './picture.ts';
import { addRamp, halves } from './ramp.ts';
import { addReview } from './review.ts';

/** Where the mix is remembered. */
const KEY = 'mix';
/** More than this is a visible difference from what was wanted. */
const VISIBLE = 3;

export function createMixer({ parent, view, storage, copy, style, sunOnGround, materials, change }: MixerDeps): Mixer {
  const first = mixOf(style), entries = entriesOf(first), { earth } = style.painting;
  let mix: Mix = first, chosen: Entry = entries[0], onScreen = false, wanted = chosen.get(first);
  /** What to draw again after every change. */
  const draws: ((mix: Mix) => void)[] = [];
  const draw = () => { for (const one of draws) one(mix); };

  const under = (sun: number): Circumstances => ({ light: style.light, sun, colours: style.filter.colours }), sunny = under(1), flat = under(sunOnGround), shade = under(0);
  const inSun = ({ name }: Entry) => name === 'ground' ? flat : sunny;
  const shown = (colour: string) => appearanceOf(colour, sunny), shownFlat = (colour: string) => appearanceOf(colour, flat);
  /** What the screen shows of everything in the sun. A palette is good or bad there, not in the pot of paint. */
  const onScreenOf = ({ palette: { ground, teams }, paintBox: { paints } }: Mix): Palette => ({ areas: [ground, earth].map(shownFlat), paints: Object.values(paints).map(shown), teams: teams.map(shown) });
  /** A hue to lean to is never on the screen itself. */
  const byScreen = () => onScreen && chosen.part !== 'leaning';

  const lookAt = (entry: Entry) => {
    chosen = entry;
    const colour = entry.get(mix);
    wanted = byScreen() ? appearanceOf(colour, inSun(entry)) : colour;
  };
  const choose = (entry: Entry) => { lookAt(entry); draw(); };
  /** Tells the game about another mix, and remembers it. */
  const use = (next: Mix) => {
    mix = next;
    change(mix);
    storage.setItem(KEY, JSON.stringify(mix));
  };
  /** The player wants this colour, as paint or on the screen. */
  const pick = (colour: string) => {
    wanted = colour;
    use(chosen.set(mix, byScreen() ? paintFor(colour, inSun(chosen)).paint : colour));
    draw();
  };
  /** Another mix that was not picked colour by colour. */
  const replace = (next: Mix) => { use(next); choose(chosen); };

  const panel = addElement(parent, 'div', PANEL), top = addElement(panel, 'div', 'display:flex;gap:8px;align-items:center;justify-content:space-between');
  const clearEyes = addEyes(top, view), does = addElement(top, 'div', 'display:flex;gap:6px');
  const copies = addButton(does, 'Copy', () => {
    copy(textOf(mix));
    sayFor(copies, 'Copied');
  });
  addButton(does, 'Reset', () => { replace(first); storage.removeItem(KEY); });

  const addChoice = (to: HTMLElement, entry: Entry) => {
    const button = addButton(to, '', () => choose(entry)), chip = addElement(button, 'span', 'display:inline-block;width:22px;height:16px;margin-right:8px;border-radius:3px;vertical-align:middle');
    button.append(entry.name);
    draws.push((now) => {
      const colour = entry.get(now);
      chip.style.background = entry.part === 'leaning' ? colour : halves(colour, appearanceOf(colour, inSun(entry)));
      button.style.cssText = `${BUTTON};text-align:left;background:${entry === chosen ? PRESSED : IDLE}`;
    });
  };
  const addChoices = (to: HTMLElement, part: Entry['part']) => {
    const row = addElement(to, 'div', 'display:flex;flex-wrap:wrap;gap:6px');
    for (const entry of entries) if (entry.part === part) addChoice(row, entry);
  };

  const now = addPart(panel, 'Chosen'), head = addElement(now, 'div', 'display:flex;gap:6px;align-items:center;margin-bottom:8px'), title = addElement(head, 'strong', 'flex:1');
  const written = addWritten(head, pick);
  const ways = [false, true].map((way) => ({ way, button: addButton(head, way ? 'On the screen' : 'As paint', () => { onScreen = way; choose(chosen); }) }));
  const faces = addElement(now, 'div', 'display:flex;height:44px;margin-bottom:8px;border-radius:4px;overflow:hidden');
  const [asPaint, asSun, asShade] = ['paint', 'in the sun', 'in the shade'].map((text) => addElement(faces, 'div', 'flex:1;padding:22px 8px 0', text));
  const picker = addPicker(now, pick), warning = addElement(now, 'p', 'margin:8px 0 0;min-height:1.5em;color:#ffc46b');
  draws.push((all) => {
    const colour = chosen.get(all), circumstances = inSun(chosen), game = chosen.part !== 'leaning';
    title.textContent = chosen.name;
    if (written.value.trim().toLowerCase() !== wanted) written.value = wanted;
    for (const [face, seen] of [[asPaint, colour], [asSun, appearanceOf(colour, circumstances)], [asShade, appearanceOf(colour, shade)]] as const) {
      face.style.background = seen;
      face.style.color = textOn(seen);
    }
    asSun.hidden = asShade.hidden = !game;
    for (const { way, button } of ways) button.style.background = way === byScreen() ? PRESSED : IDLE;
    picker.show(wanted, entries.flatMap((entry) => entry === chosen || entry.part === 'leaning' ? [] : [byScreen() ? appearanceOf(entry.get(all), inSun(entry)) : entry.get(all)]));
    warning.textContent = byScreen() && paintFor(wanted, circumstances).difference > VISIBLE ? 'No paint can look like that in this light. This one comes closest.' : '';
  });

  const paints = addPart(panel, 'Paints with their shades: painted above, in the sun below');
  for (const entry of entries) {
    if (entry.part !== 'paints') continue;
    const row = addElement(paints, 'div', 'display:grid;grid-template-columns:104px 1fr;gap:4px 8px;margin-bottom:8px');
    addChoice(row, entry);
    draws.push(addRamp(row, entry, materials, shown));
  }
  const leaning = addElement(addPart(panel, 'What all shades have in common'), 'div', '');
  addChoices(leaning, 'leaning');
  const row = addElement(leaning, 'label', 'display:grid;grid-template-columns:auto 1fr 34px;gap:8px;align-items:center;margin-top:8px', 'How much they lean'), lean = addElement(row, 'input', 'width:100%;margin:0'), much = addElement(row, 'output', 'text-align:right');
  lean.type = 'range';
  lean.min = '0';
  lean.max = '1';
  lean.step = '0.01';
  lean.addEventListener('input', () => { use({ ...mix, paintBox: { ...mix.paintBox, leaning: { ...mix.paintBox.leaning, strength: lean.valueAsNumber } } }); draw(); });
  draws.push(({ paintBox: { leaning: { strength } } }) => { lean.value = much.value = String(strength); });

  const teams = addPart(panel, 'Teams and ground');
  addChoices(teams, 'teams');
  const others = addElement(teams, 'div', 'display:flex;gap:6px;margin-top:6px');
  addChoices(others, 'world');
  const apart = addButton(others, 'Set the teams apart', () => replace({ ...mix, palette: { ...mix.palette, teams: setApart({ colours: mix.palette.teams, on: onScreenOf(mix).areas }, shown) } }));
  draws.push((all) => {
    const { teams: colours, areas: on } = onScreenOf(all);
    apart.disabled = !confusionsIn({ colours, on }).length;
    apart.style.opacity = apart.disabled ? '0.5' : '1';
  });
  const review = addReview(addPart(panel, 'Review of what the screen shows in the sun'));
  draws.push((all) => review(onScreenOf(all)));
  addPicture(addPart(panel, 'Learn from a picture'), panel, pick);

  const kept = mixFrom(storage.getItem(KEY), first);
  if (kept) { mix = kept; lookAt(chosen); change(mix); }
  draw();

  return {
    get mix() { return mix; },
    dispose() { clearEyes(); panel.remove(); },
  };
}
