import type { ModelFeed, ModelFeedDeps } from './contract.ts';

export function createModelFeed({ newest, take }: ModelFeedDeps): ModelFeed {
  let build = '', problem = '', busy = false;

  return {
    get build() { return build; },
    get problem() { return problem; },

    async check() {
      if (busy) return;
      busy = true;
      try {
        const next = await newest();
        if (next !== build) await take(next);
        build = next;
        problem = '';
      } catch (error) {
        problem = error instanceof Error ? error.message : String(error);
      } finally {
        busy = false;
      }
    },
  };
}
