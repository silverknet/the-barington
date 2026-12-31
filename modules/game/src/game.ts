import { createHud } from '@barington/hud';
import { createMovement } from '@barington/movement';
import { createPatrol } from '@barington/patrol';
import { createRender } from '@barington/render';
import { palettes } from '@barington/style';
import { createUnits } from '@barington/units';
import type { Game, GameDeps } from './contract.ts';
import { routeOf, speedOf } from './routes.ts';

/** Seconds per simulation step. The screen may draw more or less often. */
const STEP = 1 / 60;
/** After a pause, such as a hidden tab, simulate at most this much at once. */
const LONGEST_CATCH_UP = 0.1;

export function createGame({ screen, write, unitCount }: GameDeps): Game {
  const units = createUnits({ capacity: unitCount });
  const movement = createMovement({ units: units.view });
  const patrol = createPatrol({ units: units.view, positions: movement.positions, move: movement.move });
  const render = createRender({ units: units.view, positions: movement.positions, screen, palette: palettes.meadow });
  const hud = createHud({ write });

  for (let i = 0; i < unitCount; i++) {
    const unit = units.spawn();
    const route = routeOf(unit, unitCount);
    movement.place({ unit, x: route.fromX, z: route.fromZ, speed: speedOf(unit) });
    patrol.assign(route);
  }
  render.step(0);

  let previous: number | undefined;
  let waiting = 0;

  return {
    frame(now) {
      const start = performance.now();
      const frameMs = now - (previous ?? now);
      previous = now;
      waiting = Math.min(waiting + frameMs / 1000, LONGEST_CATCH_UP);
      while (waiting >= STEP) {
        patrol.step(STEP);
        movement.step(STEP);
        render.step(STEP);
        waiting -= STEP;
      }
      render.draw(waiting / STEP);
      const { drawCalls, triangles } = screen.stats;
      hud.record({ frameMs, workMs: performance.now() - start, units: unitCount, drawCalls, triangles });
    },

    dispose: render.dispose,
  };
}
