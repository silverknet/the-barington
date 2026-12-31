import { half } from '@clean/round';
import type { Reader, ReaderDeps } from './contract.ts';

export function createReader(deps: ReaderDeps): Reader {
  const total = () => {
    const { count, values } = deps.source;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += values[i];
    return sum;
  };
  return { total, halfTotal: () => half(total()) };
}
