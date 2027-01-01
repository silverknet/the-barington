import { MathUtils } from 'three';
import type { Orbit, OrbitDeps, View } from './contract.ts';

/** Degrees per pixel that the hand drags. */
const TURNS = 0.4;
const CLIMBS = 0.3;
/** How much further per pixel that the wheel turns. Two fingers that spread on a trackpad count more, because they turn it less. */
const WHEEL = 0.0015;
const PINCH = 0.01;
const CLOSEST = 1;
const FURTHEST = 400;
const STEEPEST = 88;
/** Metres above the ground that the camera stays, and that it can look at. */
const LOWEST = 0.1;
const HIGHEST_AIM = 3;

export function createOrbit({ camera, surface }: OrbitDeps): Orbit {
  let view: View = { turn: 0, height: 10, metres: 5, aim: 1 };

  const look = (wish: Partial<View>) => {
    const pick = (name: keyof View) => (Number.isFinite(wish[name]) ? wish[name] ?? view[name] : view[name]);
    const metres = MathUtils.clamp(pick('metres'), CLOSEST, FURTHEST), aim = MathUtils.clamp(pick('aim'), LOWEST, HIGHEST_AIM), turn = pick('turn');
    // From close by it can look up from further below the horizon than from far away.
    const deepest = MathUtils.radToDeg(Math.asin(Math.max((LOWEST - aim) / metres, -1)));
    const height = MathUtils.clamp(pick('height'), deepest, STEEPEST);
    view = { turn, height, metres, aim };
    const around = MathUtils.degToRad(turn), up = MathUtils.degToRad(height), flat = metres * Math.cos(up);
    camera.position.set(flat * Math.sin(around), aim + metres * Math.sin(up), flat * Math.cos(around));
    camera.lookAt(0, aim, 0);
  };
  look(view);

  let held: { readonly id: number; x: number; y: number } | undefined;
  const grab = ({ pointerId, clientX, clientY }: PointerEvent) => {
    held = { id: pointerId, x: clientX, y: clientY };
    // So that the hand may leave the picture. Only real pointers can be held.
    try { surface?.setPointerCapture(pointerId); } catch { /* It works without, as long as the hand stays inside. */ }
  };
  const drag = ({ pointerId, clientX, clientY, shiftKey, buttons }: PointerEvent) => {
    if (held?.id !== pointerId) return;
    const x = clientX - held.x, y = clientY - held.y;
    held = { id: pointerId, x: clientX, y: clientY };
    if (!shiftKey && buttons !== 2) return look({ turn: view.turn - x * TURNS, height: view.height + y * CLIMBS });
    // What the hand holds stays under it.
    const metresPerPixel = (2 * view.metres * Math.tan(MathUtils.degToRad(camera.fov / 2))) / Math.max(surface?.clientHeight ?? 1, 1);
    look({ aim: view.aim + y * metresPerPixel });
  };
  const release = ({ pointerId }: PointerEvent) => { if (held?.id === pointerId) held = undefined; };
  const scroll = (event: WheelEvent) => {
    event.preventDefault();
    look({ metres: view.metres * Math.exp(event.deltaY * (event.ctrlKey ? PINCH : WHEEL)) });
  };
  const noMenu = (event: Event) => event.preventDefault();
  surface?.addEventListener('pointerdown', grab);
  surface?.addEventListener('pointermove', drag);
  surface?.addEventListener('pointerup', release);
  surface?.addEventListener('pointercancel', release);
  surface?.addEventListener('wheel', scroll, { passive: false });
  surface?.addEventListener('contextmenu', noMenu);

  return {
    get view() { return view; },
    look,

    dispose() {
      surface?.removeEventListener('pointerdown', grab);
      surface?.removeEventListener('pointermove', drag);
      surface?.removeEventListener('pointerup', release);
      surface?.removeEventListener('pointercancel', release);
      surface?.removeEventListener('wheel', scroll);
      surface?.removeEventListener('contextmenu', noMenu);
    },
  };
}
