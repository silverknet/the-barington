import type { Reader, ReaderDeps } from './contract.ts';

export function createReader(deps: ReaderDeps): Reader {
  return {
    total() {
      let sum = 0;
      for (let i = 0; i < deps.source.count; i++) sum += deps.source.values[i];
      return sum;
    },
  };
}
