import { createAnimator } from '@barington/animator';
import { createClock } from '@barington/clock';
import { createCombat, type Actions } from '@barington/combat';
import { createCrowd } from '@barington/crowd';
import { effects } from '@barington/effects';
import { createFigures } from '@barington/figures';
import { createHud } from '@barington/hud';
import { materials } from '@barington/materials';
import { createMeadow } from '@barington/meadow';
import { createParticles } from '@barington/particles';
import { createStage } from '@barington/stage';
import { styles } from '@barington/style';
import { createTuner } from '@barington/tuner';
import { unitTypes } from '@barington/unit-types';
import { createUnits } from '@barington/units';
import type { Battle, BattleDeps } from './contract.ts';
import { armyReach, paceOf, placeOf } from './armies.ts';
import { createBlood } from './blood.ts';
import { controlsFor, type Appearance } from './tuning.ts';

/** Seconds per simulation step. Drawing happens in between, so movement stays smooth. */
const STEP = 1 / 30;
/** Seconds that a fallen knight stays on the field. */
const LIE = 12;
/** Drops, stains and sparks at once. A battle of 200 fits completely. With 2,000, stains last at least 20 seconds. */
const PARTICLES = 65536;
/** Pixels, for when nobody says how tall the picture is. */
const USUAL_HEIGHT = 900;
const FALL: Actions['fall'] = 3;

export function createBattle({ screen, write, rig, unitCount, surface, tuning }: BattleDeps): Battle {
  const movement = (name: string) => {
    const clip = rig.clips.find((one) => one.name === name);
    if (!clip) throw new Error(`the knight has no movement named ${name}`);
    return clip;
  };
  const movements = {
    ready: movement('ready'), walk: movement('walk'), run: movement('run'), swing: movement('swing'), thrust: movement('thrust'), bash: movement('bash'),
    block: movement('block'), struck: movement('struck'), taunt: movement('taunt'), fall: movement('fall'),
  };
  const style = styles.meadow, { palette, light } = style, { knight } = unitTypes;

  const units = createUnits({ capacity: unitCount });
  const crowd = createCrowd({ units: units.view });
  const combat = createCombat({ units: units.view, places: crowd.view, orders: crowd, remove: units.remove, timings: movements, lieSeconds: LIE });
  const animator = createAnimator({ units: units.view, places: crowd.view, actions: combat.actions, movements, walkSpeed: rig.walkSpeed, runSpeed: rig.runSpeed });
  const figures = createFigures({ units: units.view, places: crowd.view, poses: animator.poses, teams: combat.teams, palette, paintBox: style.paintBox, light, rig, materials });
  const particles = createParticles({ effects, capacity: PARTICLES });
  const bleed = createBlood({ hits: combat.hits, action: combat.actions.action, places: crowd.view, burst: particles.burst });
  const stage = createStage({ screen, palette, light, reach: armyReach(unitCount), ...(surface && { surface }) });
  const hud = createHud({ write });
  const clock = createClock({ stepSeconds: STEP });
  const meadow = createMeadow(style);
  const show = (now: Appearance) => { meadow.paint(now); stage.shine(now.light); figures.shine(now.light); screen.filter(now.filter); };
  screen.filter(style.filter);
  const tuner = tuning && createTuner({ ...tuning, groups: controlsFor(style, show) });
  stage.add(meadow.object);
  stage.add(figures.object);
  stage.add(particles.object);
  stage.addShadows(figures.shadows);

  for (let i = 0; i < unitCount; i++) {
    const unit = units.spawn(), team = i % 2;
    crowd.place({ unit, ...placeOf(i >> 1, team, unitCount), speed: knight.speed * paceOf(unit), radius: knight.radius });
    combat.enlist({ unit, team, type: knight });
  }

  const standing = new Uint32Array(2);
  const count = () => {
    const { end, alive } = units.view, { action } = combat.actions;
    standing.fill(0);
    for (let i = 0; i < end; i++) if (alive[i] === 1 && action[i] !== FALL) standing[combat.teams[i]]++;
  };
  count();
  figures.step(0);

  return {
    standing,

    frame(now) {
      const start = performance.now();
      clock.tick(now);
      for (let step = 0; step < clock.steps; step++) {
        combat.step(STEP);
        bleed();
        crowd.step(STEP);
        figures.step(STEP);
        count();
      }
      animator.step(clock.seconds);
      particles.step(clock.seconds);
      stage.moveCamera();
      figures.update({ between: clock.between, camera: stage.camera, height: surface?.clientHeight ?? USUAL_HEIGHT });
      stage.draw(clock.seconds);
      const { drawCalls, triangles } = screen.stats;
      hud.record({ frameMs: clock.frameMs, workMs: performance.now() - start, units: standing[0] + standing[1], drawCalls, triangles });
    },

    dispose() {
      tuner?.dispose();
      meadow.dispose();
      figures.dispose();
      particles.dispose();
      stage.dispose();
    },
  };
}
