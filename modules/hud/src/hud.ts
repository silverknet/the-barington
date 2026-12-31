import type { Hud, HudDeps } from './contract.ts';

const WRITE_EVERY_MS = 500;

const ms = (value: number) => `${value.toFixed(1)} ms`;
const count = (value: number) => value.toLocaleString('en-US');

export function createHud({ write }: HudDeps): Hud {
  let frames = 0;
  let total = 0;
  let work = 0;
  let slowest = 0;

  return {
    record(frame) {
      frames++;
      total += frame.frameMs;
      work += frame.workMs;
      slowest = Math.max(slowest, frame.frameMs);
      if (total < WRITE_EVERY_MS) return;
      write([
        `${Math.round((frames * 1000) / total)} fps, ${ms(total / frames)} per frame, slowest ${ms(slowest)}`,
        `${ms(work / frames)} in our code`,
        `${count(frame.units)} units, ${count(frame.drawCalls)} draw calls, ${count(frame.triangles)} triangles`,
      ].join('\n'));
      frames = total = work = slowest = 0;
    },
  };
}
