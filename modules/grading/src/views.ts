import { toScreen } from '@barington/colour';
import type { View } from '@barington/style';
import type { ListViews } from './contract.ts';
import { develop, type Film } from './film.ts';
import type { Change, Matrix, Mixing, Working } from './light.ts';
import { inSteps } from './steps.ts';

/** From our red, green and blue to those of Rec. 2020, which are wider. */
export const TO_WIDE: Matrix = Object.freeze([0.6274, 0.32928, 0.04332, 0.0691, 0.91954, 0.01136, 0.01639, 0.08801, 0.8956]);
/** And to the widest ones, of ACES. */
const TO_ACES: Matrix = Object.freeze([0.43963, 0.38299, 0.17738, 0.08978, 0.81344, 0.09678, 0.01754, 0.11155, 0.87091]);
const SAME: Matrix = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

const NO_MIXING: Mixing = Object.freeze([0, 0, 0, 0, 0, 0]);

const AGX: Film = Object.freeze({
  wide: TO_WIDE, inset: [0.09393, 0.04919, 0.1371, 0.10178, 0.11206, 0.07704], outset: [-0.85211, -0.1111, -0.29908, -0.02682, -0.1648, -0.23905],
  grey: 0.4894, slope: 2.4, toe: 1.5, shoulder: 1.5, power: 2.4, hue: 0.6, reds: 0, lifts: true,
});
const ACES: Film = Object.freeze({
  wide: TO_ACES, inset: [-0.2802, -0.22, -0.0728, -0.098, 0.018, 0.0132], outset: [-0.4598, -0.068, -0.0887, -0.0065, -0.0048, -0.0673],
  grey: 0.3955, slope: 3.0825, toe: 1.339, shoulder: 3.3981, power: 2.4, hue: 0, reds: 0.18, lifts: false,
});
/** Its curve is ready for the screen as it is, and it treats every colour apart. */
const FILMIC: Film = Object.freeze({ wide: SAME, inset: NO_MIXING, outset: NO_MIXING, grey: 0.5, slope: 2.1679, toe: 2.396, shoulder: 3.246, power: 1, hue: 0, reds: 0, lifts: false });

/** Light as it is. What is brighter than the screen keeps its number, so that a table of it stays exact below. */
function showStandard(colour: Working): void {
  for (let i = 0; i < 3; i++) colour[i] = toScreen(colour[i]);
}

/** Light up to here stays as it is. What is brighter is pressed together, and loses colour in the end. By the Khronos Group. */
const PRESSED_FROM = 0.8 - 0.04;
const FADING = 0.15;

function showNeutral(colour: Working): void {
  const least = Math.min(colour[0], colour[1], colour[2]), offset = least < 0.08 ? least - 6.25 * least * least : 0.04;
  for (let i = 0; i < 3; i++) colour[i] -= offset;
  const peak = Math.max(colour[0], colour[1], colour[2]);
  if (peak >= PRESSED_FROM) {
    const room = 1 - PRESSED_FROM, pressed = 1 - room * room / (peak + room - PRESSED_FROM), fade = 1 - 1 / (FADING * (peak - pressed) + 1);
    for (let i = 0; i < 3; i++) colour[i] = colour[i] * pressed / peak * (1 - fade) + pressed * fade;
  }
  showStandard(colour);
}

export const listViews: ListViews = () => ['standard', 'agx', 'filmic', 'aces', 'neutral'];

/** Turns light into what the screen shows, in place. */
export function viewOf(view: View): Change {
  const then = (show: Change): Change => (colour) => { show(colour); showStandard(colour); };
  switch (view) {
    case 'standard': return showStandard;
    case 'agx': return then(inSteps(develop(AGX)));
    case 'filmic': return develop(FILMIC);
    case 'aces': return then(develop(ACES));
    case 'neutral': return showNeutral;
  }
}
