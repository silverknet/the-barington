import type { Store } from './contract.ts';

const CAPACITY = 8;

export function createStore(): Store {
  const values = new Float32Array(CAPACITY);
  let count = 0;
  return {
    add(value) { values[count++] = value; },
    step(dt) { for (let i = 0; i < count; i++) values[i] += dt; },
    view: { get count() { return count; }, values },
  };
}
