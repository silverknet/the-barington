import type { Movement, MovementDeps } from './contract.ts';

export function createMovement({ capacity }: MovementDeps): Movement {
  const x = new Float32Array(capacity);
  const z = new Float32Array(capacity);
  const targetX = new Float32Array(capacity);
  const targetZ = new Float32Array(capacity);
  const speed = new Float32Array(capacity);
  let count = 0;

  return {
    spawn(startX, startZ, unitSpeed) {
      if (count === capacity) throw new Error(`capacity of ${capacity} units reached`);
      x[count] = targetX[count] = startX;
      z[count] = targetZ[count] = startZ;
      speed[count] = unitSpeed;
      return count++;
    },

    move({ unit, x: toX, z: toZ }) {
      if (!(unit >= 0 && unit < count)) throw new Error(`unit ${unit} does not exist`);
      targetX[unit] = toX;
      targetZ[unit] = toZ;
    },

    step(dt) {
      for (let i = 0; i < count; i++) {
        const dx = targetX[i] - x[i];
        const dz = targetZ[i] - z[i];
        const distance = Math.sqrt(dx * dx + dz * dz);
        const reach = speed[i] * dt;
        const share = distance > reach ? reach / distance : 1;
        x[i] += dx * share;
        z[i] += dz * share;
      }
    },

    units: { get count() { return count; }, x, z },
  };
}
