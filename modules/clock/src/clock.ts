import type { Clock, ClockDeps } from './contract.ts';

/** After a pause, such as a hidden tab, this many seconds are simulated at most. */
const LONGEST = 0.1;

export function createClock({ stepSeconds }: ClockDeps): Clock {
  let previous: number | undefined;
  let steps = 0, waiting = 0, seconds = 0, frameMs = 0;

  return {
    get steps() { return steps; },
    get between() { return waiting / stepSeconds; },
    get seconds() { return seconds; },
    get frameMs() { return frameMs; },

    tick(now) {
      frameMs = now - (previous ?? now);
      previous = now;
      seconds = Math.min(Math.max(frameMs / 1000, 0), LONGEST);
      waiting += seconds;
      steps = Math.floor(waiting / stepSeconds);
      waiting -= steps * stepSeconds;
    },
  };
}
