import { chance } from '@barington/chance';
import type { Actions } from '@barington/combat';
import type { Animator, AnimatorDeps } from './contract.ts';

const ACTIONS: Actions = Object.freeze({ none: 0, swing: 1, struck: 2, fall: 3, thrust: 4, bash: 5, block: 6, taunt: 7 });
/** Movements by number: the actions keep theirs, and those without an action come after. */
const READY = 0;
const WALK = 8;
const RUN = 9;
/** Seconds to flow from one movement into the next. */
const FADE = 0.15;
/** Metres per second. The gap keeps a unit that is pushed around from switching back and forth. */
const STARTS_WALKING = 0.4;
const STOPS_WALKING = 0.18;
const STARTS_RUNNING = 2.3;
const STOPS_RUNNING = 1.9;
/** One number per use of chance. */
const PLACE = 21;
const TEMPO = 22;

export function createAnimator({ units, places, actions, movements, walkSpeed, runSpeed }: AnimatorDeps): Animator {
  const { alive } = units;
  const capacity = alive.length;
  const { ready, swing, struck, fall, thrust, bash, block, taunt, walk, run } = movements;
  const byNumber = [ready, swing, struck, fall, thrust, bash, block, taunt, walk, run];
  const start = Int32Array.from(byNumber, (clip) => clip.start);
  const rows = Int32Array.from(byNumber, (clip) => clip.rows);
  const repeats = Uint8Array.from(byNumber, (clip) => (clip.repeats ? 1 : 0));
  const perSecond = Float32Array.from(byNumber, (clip) => (clip.repeats ? clip.rows : clip.rows - 1) / clip.seconds);

  const from = new Float32Array(capacity), to = new Float32Array(capacity), mix = new Float32Array(capacity);
  const shows = new Uint8Array(capacity), known = new Uint8Array(capacity), seen = new Uint16Array(capacity);
  /** The action has been shown to its end. */
  const over = new Uint8Array(capacity);
  /** Everybody breathes at a pace of their own. */
  const tempo = Float32Array.from(alive, (_, unit) => 0.8 + chance(unit, 0, TEMPO) * 0.4);
  /** The place in the movement, in rows, and the seconds left of flowing into it. */
  const place = new Float32Array(capacity), fade = new Float32Array(capacity);

  /** What the feet do. Nobody runs backwards. */
  const gait = (pace: number, forwards: number, shown: number) => {
    if (forwards > (shown === RUN ? STOPS_RUNNING : STARTS_RUNNING)) return RUN;
    return pace > (shown >= WALK ? STOPS_WALKING : STARTS_WALKING) ? WALK : READY;
  };

  /** Repeating movements begin somewhere different for every unit, so a crowd never moves as one. */
  const firstPlace = (unit: number, movement: number) => (repeats[movement] === 1 ? chance(unit, movement, PLACE) * rows[movement] : 0);

  return {
    poses: { from, to, mix },

    step(dt) {
      const { end } = units;
      const { speed, ahead } = places;
      const { action, begun } = actions;
      for (let i = 0; i < end; i++) {
        if (alive[i] !== 1) { known[i] = 0; continue; }
        if (begun[i] !== seen[i]) over[i] = 0;
        const pace = speed[i], doing = over[i] === 1 ? ACTIONS.none : action[i];
        const wanted = doing !== ACTIONS.none ? doing : gait(pace, ahead[i], shows[i]);
        const again = doing !== ACTIONS.none && begun[i] !== seen[i];
        if (known[i] === 0 || wanted !== shows[i] || again) {
          if (known[i] === 1) {
            if (fade[i] > 0 && mix[i] > 0.5) from[i] = to[i];
            fade[i] = FADE;
          } else fade[i] = 0;
          known[i] = 1;
          shows[i] = wanted;
          place[i] = firstPlace(i, wanted);
        }
        seen[i] = begun[i];

        const count = rows[wanted], first = start[wanted];
        // The feet go backwards when the unit does.
        const rhythm = wanted === WALK ? (ahead[i] < -0.3 * pace ? -pace : pace) / walkSpeed : wanted === RUN ? pace / runSpeed : repeats[wanted] === 1 ? tempo[i] : 1;
        let at = place[i] + perSecond[wanted] * dt * rhythm;
        if (at < 0) at += count;
        if (at >= count) at = repeats[wanted] === 1 ? at % count : count - 1;
        else if (repeats[wanted] === 0 && at > count - 1) at = count - 1;
        place[i] = at;
        if (repeats[wanted] === 0 && wanted !== ACTIONS.fall && at === count - 1) over[i] = 1;
        const row = Math.floor(at), next = row + 1 < count ? row + 1 : repeats[wanted] === 1 ? 0 : row;
        fade[i] -= dt;
        if (fade[i] > 0) {
          to[i] = first + row;
          mix[i] = 1 - fade[i] / FADE;
        } else {
          from[i] = first + row;
          to[i] = first + next;
          mix[i] = at - row;
        }
      }
    },
  };
}
