import { createClock } from '@barington/clock';
import { createFigures } from '@barington/figures';
import { createHud } from '@barington/hud';
import { materials } from '@barington/materials';
import { createMeadow } from '@barington/meadow';
import { createOrbit } from '@barington/orbit';
import { createPoser } from '@barington/poser';
import { createRemote } from '@barington/remote';
import type { Rig } from '@barington/rig';
import { createStage } from '@barington/stage';
import { styles } from '@barington/style';
import type { CharacterDesk, CharacterDeskDeps } from './contract.ts';

/** Seconds per simulation step. Nothing is simulated here, but the clock wants to know. */
const STEP = 1 / 30;
/** The haze begins as far away as on a battlefield of this many metres. */
const REACH = 40;
/** Pixels, for when nobody says how tall the picture is: a window next to a chat. */
const USUAL_HEIGHT = 600;

export function createCharacterDesk({ screen, write, rig: first, surface, controls }: CharacterDeskDeps): CharacterDesk {
  const style = styles.meadow, { palette, paintBox, painting, light } = style;
  const stage = createStage({ screen, palette, light, reach: REACH }), meadow = createMeadow({ palette, painting }), clock = createClock({ stepSeconds: STEP });
  const orbit = createOrbit({ camera: stage.camera, ...(surface && { surface }) }), poser = createPoser(first);
  /** One unit that stands in the middle of the world and looks along z. */
  const units = { end: 1, alive: [1] }, places = { x: [0], z: [0], facingX: [0], facingZ: [1], speed: [0], ahead: [0] };
  screen.filter(style.filter);
  stage.add(meadow.object);

  const build = (rig: Rig) => {
    const figures = createFigures({ units, places, poses: poser.poses, teams: [0], palette, paintBox, light, rig, materials });
    figures.step(0);
    stage.add(figures.object);
    stage.addShadows(figures.shadows);
    return { figures, rig };
  };
  const remove = ({ figures }: ReturnType<typeof build>) => {
    figures.object.removeFromParent();
    figures.shadows.removeFromParent();
    figures.dispose();
  };
  let newest = build(first), older: typeof newest | undefined, shown = newest;
  const show = (next: typeof newest) => {
    shown = next;
    for (const one of [newest, older]) if (one) one.figures.object.visible = one.figures.shadows.visible = one === shown;
    poser.use(shown.rig);
  };
  const before = (wanted: boolean) => show(wanted && older ? older : newest);

  const hud = createHud({ write(text) {
    const { near, middle } = shown.figures.shown;
    write(`${near ? 'near' : middle ? 'middle' : 'far'} version${shown === newest ? '' : ', before the latest change'}\n${text}`);
  } });
  const remote = controls && createRemote({ parent: controls, movements: first.clips.map(({ name }) => name), play: poser.play, look: orbit.look, before });

  return {
    get now() {
      const { movement, moment, pace } = poser;
      return { movement, moment, pace, ...orbit.view };
    },
    play: poser.play,
    look: orbit.look,
    before,

    replace(rig) {
      if (older) remove(older);
      older = newest;
      newest = build(rig);
      show(newest);
    },

    frame(now) {
      const start = performance.now();
      clock.tick(now);
      poser.step(clock.seconds);
      stage.moveCamera();
      shown.figures.update({ between: 1, camera: stage.camera, height: surface?.clientHeight ?? USUAL_HEIGHT });
      stage.draw(clock.seconds);
      const { movement, moment, pace } = poser, { drawCalls, triangles } = screen.stats;
      remote?.show({ movement, moment, pace, before: shown !== newest, changed: older !== undefined });
      hud.record({ frameMs: clock.frameMs, workMs: performance.now() - start, units: 1, drawCalls, triangles });
    },

    dispose() {
      remote?.dispose();
      orbit.dispose();
      for (const one of [newest, older]) if (one) remove(one);
      meadow.dispose();
      stage.dispose();
    },
  };
}
