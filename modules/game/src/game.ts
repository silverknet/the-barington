import { createClock } from '@barington/clock';
import { createHud } from '@barington/hud';
import { createMovement } from '@barington/movement';
import { createPatrol } from '@barington/patrol';
import { createRender } from '@barington/render';
import { styles } from '@barington/style';
import { createUnits } from '@barington/units';
import type { Game, GameDeps } from './contract.ts';
import { routeOf, speedOf } from './routes.ts';

/** Seconds per simulation step. The screen may draw more or less often. */
const STEP = 1 / 60;

export function createGame({ screen, write, unitCount }: GameDeps): Game {
  const { palette, light } = styles.meadow;
  const units = createUnits({ capacity: unitCount });
  const movement = createMovement({ units: units.view });
  const patrol = createPatrol({ units: units.view, positions: movement.positions, move: movement.move });
  const render = createRender({ units: units.view, positions: movement.positions, screen, palette, light });
  const hud = createHud({ write });
  const clock = createClock({ stepSeconds: STEP });

  for (let i = 0; i < unitCount; i++) {
    const unit = units.spawn();
    const route = routeOf(unit, unitCount);
    movement.place({ unit, x: route.fromX, z: route.fromZ, speed: speedOf(unit) });
    patrol.assign(route);
  }
  render.step(0);

  return {
    frame(now) {
      const start = performance.now();
      clock.tick(now);
      for (let step = 0; step < clock.steps; step++) {
        patrol.step(STEP);
        movement.step(STEP);
        render.step(STEP);
      }
      render.draw(clock.between);
      const { drawCalls, triangles } = screen.stats;
      hud.record({ frameMs: clock.frameMs, workMs: performance.now() - start, units: unitCount, drawCalls, triangles });
    },

    dispose: render.dispose,
  };
}
