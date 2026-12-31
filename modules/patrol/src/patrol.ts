import type { Patrol, PatrolDeps } from './contract.ts';

/** How close counts as arrived, squared, in metres. */
const ARRIVED = 0.0001;
/** What a unit is doing: nothing, or walking to one end of its route. */
const IDLE = 0;
const OUT = 1;
const BACK = 2;

export function createPatrol({ units, positions, move }: PatrolDeps): Patrol {
  const { alive } = units;
  const heading = new Uint8Array(alive.length);
  const fromX = new Float32Array(alive.length);
  const fromZ = new Float32Array(alive.length);
  const toX = new Float32Array(alive.length);
  const toZ = new Float32Array(alive.length);

  const send = (unit: number, direction: number) => {
    heading[unit] = direction;
    move(direction === OUT ? { unit, x: toX[unit], z: toZ[unit] } : { unit, x: fromX[unit], z: fromZ[unit] });
  };

  return {
    assign(route) {
      const { unit } = route;
      if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`);
      fromX[unit] = route.fromX;
      fromZ[unit] = route.fromZ;
      toX[unit] = route.toX;
      toZ[unit] = route.toZ;
      send(unit, OUT);
    },

    step() {
      const { end } = units;
      const { x, z } = positions;
      for (let i = 0; i < end; i++) {
        if (heading[i] === IDLE) continue;
        if (alive[i] !== 1) { heading[i] = IDLE; continue; }
        const out = heading[i] === OUT;
        const dx = (out ? toX[i] : fromX[i]) - x[i];
        const dz = (out ? toZ[i] : fromZ[i]) - z[i];
        if (dx * dx + dz * dz < ARRIVED) send(i, out ? BACK : OUT);
      }
    },
  };
}
