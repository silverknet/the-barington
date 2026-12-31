import { items } from '@clean/items';
import { createReader } from '@clean/reader';
import { createStore } from '@clean/store';
import type { App } from './contract.ts';

export function createApp(): App {
  const store = createStore();
  const reader = createReader({ source: store.view });
  return {
    run() {
      store.add(items.stone.weight);
      store.step(1);
      return reader.halfTotal();
    },
  };
}
