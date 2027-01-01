import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { colourOf } from '@barington/colour';
import { materials } from '@barington/materials';
import { styles } from '@barington/style';
import { BUILT, MODELS, STAMPS, stampOf } from './recipe.ts';

/**
 * Builds every model from its recipe in tools/. The game's own materials decide the names and colours in Blender too.
 * Another Blender: BLENDER=/path/to/blender npm run assets
 */
const root = join(import.meta.dirname, '..');
/** For us, such as the .blend file. */
const work = join(root, 'tools/gen');
const blender = process.env['BLENDER'] ?? '/Applications/Blender.app/Contents/MacOS/Blender';
/** A recipe takes seconds. Something is wrong if it takes this long. */
const LONGEST_MS = 120_000;

if (!existsSync(blender)) throw new Error(`Blender is not at ${blender}. Install it, or set BLENDER to where it is.`);
for (const folder of [work, BUILT]) mkdirSync(folder, { recursive: true });
// Blender gets every shade worked out, because only the game knows how.
const mixed = Object.entries(materials).map(([name, material]) => [name, { ...material, colour: colourOf(material.colour, styles.meadow.paintBox) }]);
writeFileSync(join(work, 'materials.json'), JSON.stringify(Object.fromEntries(mixed), null, 2));
for (const model of MODELS) {
  const recipe = join(root, 'tools', model, 'build.py');
  // Without --python-exit-code Blender reports success even when the recipe fails.
  const { status, stdout, stderr } = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', recipe, '--', work, BUILT], { encoding: 'utf8', timeout: LONGEST_MS });
  if (status !== 0) throw new Error(`${model} could not be built:\n${stdout}\n${stderr}`);
  console.log(`Built ${model}.`);
}
writeFileSync(STAMPS, `${JSON.stringify(Object.fromEntries(MODELS.map((model) => [model, stampOf(model)])), null, 2)}\n`);
