import { colourOf } from '@barington/colour';
import { addElement } from '@barington/elements';
import type { Materials } from '@barington/materials';
import type { Mix } from './contract.ts';
import type { Entry } from './mix.ts';
import { QUIET } from './page.ts';

/** Shades that are shown of every paint. */
const SHADES: readonly number[] = Object.freeze([-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8]);

/** One colour above and another below. */
export const halves = (above: string, below: string) => `linear-gradient(${above} 50%, ${below} 50%)`;

/** All shades of a paint, as painted and as the game shows them, and which materials use one. Returns what to do after a change. */
export function addRamp(to: HTMLElement, { paint }: Entry, materials: Materials, inSun: (colour: string) => string): (mix: Mix) => void {
  if (!paint) return () => {};
  const ramp = addElement(to, 'div', 'display:flex;height:28px;border-radius:3px;overflow:hidden'), chips = SHADES.map((lighter) => ({ lighter, chip: addElement(ramp, 'span', 'flex:1') }));
  const uses = addElement(to, 'div', `grid-column:2;display:flex;flex-wrap:wrap;gap:0 10px;${QUIET}`);
  const used = Object.entries(materials).flatMap(([name, { colour }]) => typeof colour === 'object' && colour.of === paint ? [{ name, colour }] : []).sort((a, b) => a.colour.lighter - b.colour.lighter);
  const dots = used.map(({ name, colour }) => {
    const use = addElement(uses, 'span', ''), dot = addElement(use, 'i', 'display:inline-block;width:9px;height:9px;margin-right:4px;border-radius:50%');
    use.append(name);
    return { dot, colour };
  });
  return ({ paintBox }) => {
    for (const { lighter, chip } of chips) {
      const colour = colourOf({ of: paint, lighter }, paintBox);
      chip.style.background = halves(colour, inSun(colour));
      chip.title = `lighter: ${lighter} is ${colour}`;
    }
    for (const { dot, colour } of dots) dot.style.background = colourOf(colour, paintBox);
  };
}
