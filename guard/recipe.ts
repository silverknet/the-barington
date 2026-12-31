import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { materials } from '@barington/materials';

const root = join(import.meta.dirname, '..');

/** Every model that is built from a recipe in tools/. */
export const MODELS = ['knight'];
/** Everything in here is sent to players. */
export const BUILT = join(root, 'public/gen');
/** Says which recipe each model was built from. */
export const STAMPS = join(BUILT, 'recipes.json');

/** Changes whenever a model has to be built again. Colours do not count, because the game adds those. */
export function stampOf(model: string): string {
  const folder = join(root, 'tools', model);
  const hash = createHash('sha256').update(Object.keys(materials).join());
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.py')).toSorted()) hash.update(file).update(readFileSync(join(folder, file)));
  return hash.digest('hex').slice(0, 16);
}
