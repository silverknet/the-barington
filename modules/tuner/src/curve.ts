import { curveAt } from '@barington/grading';
import type { CurvePoint } from '@barington/style';
import type { CurveControl } from './contract.ts';
import { rounded, type Field, type Place } from './field.ts';

/** Size of the graph in its own units. */
const WIDE = 100;
const HIGH = 62;
/** How near a click has to be to take a point, in the units of the graph. */
const NEAR = 5;
/** Points stay this far apart, from left to right. */
const APART = 0.01;

/** What was remembered, if it is a curve. */
function curveIn(kept: unknown): readonly CurvePoint[] | undefined {
  if (!Array.isArray(kept) || kept.length < 2) return undefined;
  const list: readonly unknown[] = kept, points: CurvePoint[] = [];
  for (const one of list) {
    if (!Array.isArray(one)) return undefined;
    const [x, y]: readonly unknown[] = one, before = points.at(-1)?.[0] ?? -1;
    if (typeof x !== 'number' || typeof y !== 'number' || !(x > before && x >= 0 && x <= 1 && y >= 0 && y <= 1)) return undefined;
    points.push([x, y]);
  }
  return points;
}

/** A graph in which the player drags points, adds them with a click and removes them with a double click. */
export function addCurve({ label, value, change }: CurveControl, { add, into, remember }: Place): Field {
  const page = into.ownerDocument;
  const row = add(into, 'div', 'margin-top:6px'), name = add(row, 'span', 'cursor:default', label), graph = page.createElementNS('http://www.w3.org/2000/svg', 'svg');
  graph.setAttribute('viewBox', `0 0 ${WIDE} ${HIGH}`);
  graph.setAttribute('aria-label', label);
  graph.style.cssText = `display:block;width:100%;aspect-ratio:${WIDE}/${HIGH};margin-top:4px;background:#fff1;border-radius:4px;overflow:visible;cursor:crosshair;touch-action:none`;
  row.append(graph);
  const draw = (kind: 'path' | 'circle', attributes: { readonly [name: string]: string | number }) => {
    const shape = page.createElementNS('http://www.w3.org/2000/svg', kind);
    for (const [key, one] of Object.entries(attributes)) shape.setAttribute(key, String(one));
    graph.append(shape);
  };
  let points = value, held = -1;

  const show = () => {
    graph.replaceChildren();
    const line = Array.from({ length: WIDE + 1 }, (_, x) => `${x},${((1 - curveAt(points, x / WIDE)) * HIGH).toFixed(2)}`);
    draw('path', { d: `M${line.join('L')}`, fill: 'none', stroke: '#fff', 'stroke-width': 1 });
    draw('path', { d: `M0,${HIGH}L${WIDE},0`, stroke: '#fff4', 'stroke-width': 0.5 });
    for (const [x, y] of points) draw('circle', { cx: x * WIDE, cy: (1 - y) * HIGH, r: 2, fill: '#fff' });
  };
  const set = (wanted: readonly CurvePoint[]) => { points = wanted; show(); change(points); };
  /** Where the pointer is, from 0 to 1, from the bottom left. */
  const placeOf = ({ clientX, clientY }: MouseEvent): CurvePoint => {
    const { left, top, width, height } = graph.getBoundingClientRect();
    return [(clientX - left) / width, 1 - (clientY - top) / height];
  };
  const pointNear = ([x, y]: CurvePoint) => points.findIndex((point) => Math.hypot((point[0] - x) * WIDE, (point[1] - y) * HIGH) < NEAR);
  const between = (wanted: number, least: number, most: number) => rounded(Math.min(most, Math.max(least, wanted)));

  const move = (event: PointerEvent) => {
    // The button may have been let go outside of the window.
    if (!event.buttons) return letGo();
    const [x, y] = placeOf(event), before = points[held - 1]?.[0] ?? -APART, after = points[held + 1]?.[0] ?? 1 + APART;
    set(points.with(held, [between(x, before + APART, after - APART), between(y, 0, 1)]));
    remember();
  };
  const letGo = () => {
    page.removeEventListener('pointermove', move);
    page.removeEventListener('pointerup', letGo);
  };

  graph.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const place = placeOf(event);
    held = pointNear(place);
    if (held < 0) {
      const next = points.findIndex(([x]) => x > place[0]);
      held = next < 0 ? points.length : next;
      const before = points[held - 1]?.[0] ?? -APART, after = points[held]?.[0] ?? 1 + APART;
      // There is no room between two points that touch.
      if (after - before < 2 * APART) return;
      set(points.toSpliced(held, 0, [between(place[0], before + APART, after - APART), between(place[1], 0, 1)]));
      remember();
    }
    page.addEventListener('pointermove', move);
    page.addEventListener('pointerup', letGo);
  });
  graph.addEventListener('dblclick', (event) => {
    const point = pointNear(placeOf(event));
    if (point < 0 || points.length <= 2) return;
    set(points.toSpliced(point, 1));
    remember();
  });
  const reset = () => set(value);
  name.addEventListener('dblclick', () => { reset(); remember(); });
  show();

  return {
    label,
    value: () => points,
    restore(kept) {
      const wanted = curveIn(kept);
      if (wanted && String(wanted) !== String(value)) set(wanted);
    },
    reset,
  };
}
