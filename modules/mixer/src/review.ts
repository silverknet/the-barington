import { confusionsIn, reviewPalette, type Finding, type Palette } from '@barington/colour';
import { addElement } from '@barington/elements';
import { QUIET } from './page.ts';

/** Only the worst ones are written out. */
const SHOWN = 4;

const short = (value: number) => String(Math.round(value * 10) / 10);

/** What the player reads about a rule, when the palette follows it and when it does not. */
function textFor({ rule, value, limit, passes }: Finding): string {
  switch (rule) {
    case 'teams apart': return passes ? `Everybody can tell the teams apart, also on the ground (${short(value)}, at least ${limit}).` : `Some people mix up teams, or a team and the ground (${short(value)}, should be ${limit}).`;
    case 'teams strongest': return passes ? `Every team has a stronger colour than the ground (${short(value)} times).` : `The ground is more colourful than a team, which has ${Math.round(value * 100)}% of its strength.`;
    case 'light and dark': return passes ? `There are light and dark colours (${short(value)} apart, at least ${limit}).` : `All colours are about equally light (${short(value)} apart, should be ${limit}).`;
    case 'few hues': return passes ? `Few hues next to the teams: ${value}, at most ${limit}.` : `Many hues next to the teams: ${value}. People like 2 or ${limit}.`;
  }
}

/** Says how good the palette is. Returns what to do after a change. */
export function addReview(to: HTMLElement): (palette: Palette) => void {
  const list = addElement(to, 'div', '');
  return (palette) => {
    const { teams, areas } = palette;
    list.replaceChildren();
    const names = [...teams.map((_, team) => `team ${team + 1}`), 'ground', 'bare earth'];
    for (const finding of reviewPalette(palette)) {
      const line = addElement(list, 'p', 'margin:0 0 4px;display:grid;grid-template-columns:18px 1fr');
      addElement(line, 'span', `color:${finding.passes ? '#9ad08a' : '#ffc46b'}`, finding.passes ? '✓' : '!');
      addElement(line, 'span', '', textFor(finding));
    }
    for (const { one, other, eye, difference } of confusionsIn({ colours: teams, on: areas }).slice(0, SHOWN))
      addElement(list, 'p', `margin:0 0 2px 18px;${QUIET}`, `${names[one]} and ${names[other]}, ${eye === 'everyone' ? 'for everybody' : `for eyes ${eye}`}: ${short(difference)}`);
  };
}
