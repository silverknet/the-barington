import type { Units, UnitsDeps } from './contract.ts';

export function createUnits({ capacity }: UnitsDeps): Units {
  const alive = new Uint8Array(capacity);
  const free = new Uint32Array(capacity);
  let freeCount = 0;
  let end = 0;

  return {
    spawn() {
      if (freeCount === 0 && end === capacity) throw new Error(`capacity of ${capacity} units reached`);
      const unit = freeCount > 0 ? free[--freeCount] : end++;
      alive[unit] = 1;
      return unit;
    },

    remove(unit) {
      if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`);
      alive[unit] = 0;
      free[freeCount++] = unit;
    },

    view: { get end() { return end; }, alive },
  };
}
