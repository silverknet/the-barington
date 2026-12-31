import type { Movement, MovementDeps } from './contract.ts';

export function createMovement({ units }: MovementDeps): Movement {
  const { alive } = units;
  const x = new Float32Array(alive.length);
  const z = new Float32Array(alive.length);
  const targetX = new Float32Array(alive.length);
  const targetZ = new Float32Array(alive.length);
  const speed = new Float32Array(alive.length);

  const requireAlive = (unit: number) => {
    if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`);
  };

  return {
    place(command) {
      const { unit } = command;
      requireAlive(unit);
      x[unit] = targetX[unit] = command.x;
      z[unit] = targetZ[unit] = command.z;
      speed[unit] = command.speed;
    },

    move(command) {
      const { unit } = command;
      requireAlive(unit);
      targetX[unit] = command.x;
      targetZ[unit] = command.z;
    },

    step(dt) {
      const { end } = units;
      for (let i = 0; i < end; i++) {
        if (alive[i] !== 1) continue;
        const dx = targetX[i] - x[i];
        const dz = targetZ[i] - z[i];
        const distance = Math.sqrt(dx * dx + dz * dz);
        const reach = speed[i] * dt;
        const share = distance > reach ? reach / distance : 1;
        x[i] += dx * share;
        z[i] += dz * share;
      }
    },

    positions: { x, z },
  };
}
