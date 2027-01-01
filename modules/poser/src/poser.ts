import type { Poser, PoserDeps } from './contract.ts';

export function createPoser({ clips: first }: PoserDeps): Poser {
  const from = new Float32Array(1), to = new Float32Array(1), mix = new Float32Array(1);
  let clips = first, clip = firstOf(first), moment = 0, pace = 1;

  const show = () => {
    const { start, rows, repeats } = clip, last = rows - 1;
    const at = moment * (repeats ? rows : last), row = Math.min(Math.floor(at), last);
    from[0] = start + row;
    to[0] = start + (row < last ? row + 1 : repeats ? 0 : last);
    mix[0] = at - row;
  };
  const jump = (next: number) => { moment = clip.repeats || next > 1 ? next % 1 : Math.max(next, 0); };
  show();

  return {
    get movement() { return clip.name; },
    get moment() { return moment; },
    get pace() { return pace; },
    poses: { from, to, mix },

    play(command) {
      const next = clips.find(({ name }) => name === command.movement);
      if (next) { clip = next; moment = 0; }
      if (command.moment !== undefined) jump(command.moment);
      if (command.pace !== undefined) pace = command.pace;
      show();
    },

    use({ clips: others }) {
      const same = others.find(({ name }) => name === clip.name);
      clips = others;
      clip = same ?? firstOf(others);
      if (!same) moment = 0;
      show();
    },

    step(dt) {
      if (pace === 0) return;
      jump(moment + (dt * pace) / clip.seconds);
      show();
    },
  };
}

function firstOf(clips: PoserDeps['clips']) {
  const [clip] = clips;
  if (!clip) throw new Error('the model has no movements');
  return clip;
}
