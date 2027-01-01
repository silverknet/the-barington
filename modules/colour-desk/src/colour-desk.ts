import { createClock } from '@barington/clock';
import { createCrowd } from '@barington/crowd';
import { createFigures } from '@barington/figures';
import { createHud } from '@barington/hud';
import { materials } from '@barington/materials';
import { createMeadow } from '@barington/meadow';
import { createMixer, type Mix } from '@barington/mixer';
import { createStage } from '@barington/stage';
import { styles } from '@barington/style';
import { unitTypes } from '@barington/unit-types';
import { createUnits } from '@barington/units';
import type { ColourDesk, ColourDeskDeps } from './contract.ts';

/** Seconds per step of the knights. */
const STEP = 1 / 30;
/** Knights of each team stand in a small wedge: metres beside and behind the first one. */
const WEDGE = [{ beside: 0, behind: 0 }, { beside: -0.95, behind: 1.2 }, { beside: 1, behind: 1.3 }, { beside: 0.1, behind: 2.5 }] as const;
/** The teams stand in two rows: metres between the first knights of two teams, beside and behind each other. */
const ROWS = 2;
const BESIDE = 3.7;
const BEHIND = 4.4;
/** Metres around the middle that the camera shows at first. */
const REACH = 3.3;
/** Share of the sun that falls on flat ground, from where the stage puts it. */
const SUN_ON_FLAT = 0.72;

export function createColourDesk({ screen, write, rig, surface, mixing }: ColourDeskDeps): ColourDesk {
  const ready = rig.clips.find(({ name }) => name === 'ready');
  if (!ready) throw new Error('the knight has no movement named ready');
  const style = styles.meadow, { palette, paintBox, painting, light } = style, { knight } = unitTypes;
  const capacity = palette.teams.length * WEDGE.length, teams = Uint8Array.from({ length: capacity }, (_, unit) => Math.floor(unit / WEDGE.length));
  const units = createUnits({ capacity }), crowd = createCrowd({ units: units.view });
  /** Everybody holds the first pose of this movement, because colours are easier to judge on something still. */
  const still = new Float32Array(capacity).fill(ready.start), poses = { from: still, to: still, mix: new Float32Array(capacity) };
  const figures = createFigures({ units: units.view, places: crowd.view, poses, teams, palette, paintBox, light, rig, materials });
  const stage = createStage({ screen, palette, light, reach: REACH, ...(surface && { surface }) }), meadow = createMeadow({ palette, painting });
  const clock = createClock({ stepSeconds: STEP }), hud = createHud({ write });
  // Colours are judged on all knights at once, so nothing is out of focus.
  screen.filter({ ...style.filter, focus: { ...style.filter.focus, blur: 0 } });
  stage.add(meadow.object);
  stage.add(figures.object);
  stage.addShadows(figures.shadows);

  const columns = Math.ceil(palette.teams.length / ROWS);
  for (const team of teams) {
    const unit = units.spawn(), { beside, behind } = WEDGE[unit % WEDGE.length];
    crowd.place({ unit, x: (team % columns - (columns - 1) / 2) * BESIDE + beside, z: 3.2 - Math.floor(team / columns) * BEHIND - behind, facingX: 0.25, facingZ: 1, speed: knight.speed, radius: knight.radius });
  }
  figures.step(0);

  let mix: Mix = { palette, paintBox };
  const mixer = mixing && createMixer({
    ...mixing, style, sunOnGround: SUN_ON_FLAT, materials,
    change(next) {
      mix = next;
      figures.paint(mix);
      meadow.paint({ palette: mix.palette, painting });
    },
  });

  return {
    get mix() { return mix; },

    frame(now) {
      const start = performance.now();
      clock.tick(now);
      stage.moveCamera();
      figures.update({ between: 1, camera: stage.camera, height: surface?.clientHeight ?? 900 });
      stage.draw(clock.seconds);
      const { drawCalls, triangles } = screen.stats;
      hud.record({ frameMs: clock.frameMs, workMs: performance.now() - start, units: capacity, drawCalls, triangles });
    },

    dispose() {
      mixer?.dispose();
      meadow.dispose();
      figures.dispose();
      stage.dispose();
    },
  };
}
