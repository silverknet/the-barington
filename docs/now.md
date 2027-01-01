# Now

Built: the module checks in `guard/`, and three pages in the browser. `npm run dev` starts them, always on http://localhost:5173, where a start page lists them. A new page in the main folder appears there by itself, with its title, its description and its links from `<head>`:

- `/battle.html`: two armies of knights with skeletons, ten movements and generated materials. Warbands charge through the enemy line, and everybody swings, thrusts, blocks, bashes and taunts in their own way. Hits bleed, and shields throw sparks. They fight on a painted green ground, in light with its own colours, and post effects finish the picture. The panel on the right tunes all of it while it runs, a box there turns the effects off, a double click on a name brings its first value back, and Copy takes the values along for the style file. Add `?units=2000` for more. Drag to move, right-drag to turn, scroll to zoom.
- `/colours.html`: the colour desk. Knights of every team stand still in the light of the game, next to a panel to mix all colours, see them through other eyes, and take colours from a picture. Copy takes them along for the style file. More in [colour](colour.md).
- `/character.html`: the knight alone, as the game draws him, to look at while an agent changes him. Every movement can be stopped at any moment. After `npm run assets` the new knight takes the place of the old one by himself, and Before shows the old one again. Drag to turn, shift-drag to look higher or lower, scroll to zoom. In VS Code: Cmd+Shift+P, Browser: Open Integrated Browser.
- `/units.html`: 2,000 simple walking units, on WebGL and WebGPU. Add `?backend=webgpu&units=5000` to compare.

Commands:

- `npm run assets` builds the models with Blender, after a change in `tools/`. The built model is in the repo, and a test fails when it is older than its recipe.
- `npm run look swing 0.4` takes pictures of the knight from every side, here in the middle of a swing, so that an agent sees what it changed. They are in `tools/gen/look/`, next to the ones from before.
- `npm run measure battle 2000` measures the battle, `npm run measure 2000` the simple units. Each takes about a minute, opens windows, and stops if the computer is hot or busy.

Not there yet: the look is a placeholder, knights fight without formations or orders, and there are no trees, shrubs or hills.

The focus blur gives the look of tilt shift on a field seen from above, because there the depth follows the height in the picture.

Next, once the grass is merged: **graphics levels**, as one small module with one file per level that sets every dial. The first dial is the resolution, perhaps set by the frame rate itself. The size of the small picture for the focus is another. Every new effect that costs much gets a dial from the start.

## Next for the checks

- Run `npm run check` on GitHub, and only merge when it passes.
- Break code automatically to prove the tests notice.
- A separate reviewer agent for what tools miss: bloated contracts, vague modules, copied logic.
- In development, detect a module changing another module's data while the game runs.

## When the first unit types exist

- `npm run show knight`: every final fact about a unit, where it comes from, and its ability files.

## Milestone 1: prove the whole flow

One style file, three textures, and a house, a tree and a unit, shown in a scene with 2,000 moving units.

Done when:
- Saving a model in Blender updates the running game without manual steps.
- Changing a palette colour in the style file changes every asset.
- Frame time, draw calls and triangles are on screen, and 2,000 units hold 60 fps on the M4.
- The simulation runs in Node without a browser.

## Open decisions

| Decision | How we settle it |
|---|---|
| Art direction | Martin names two or three reference games. Their screenshots can go straight into the colour desk |
| Colours of the teams | Some people mix up three pairs today, see [colour](colour.md). Martin picks on the colour desk |
| Dropping plain WebGL from `screen` | The renderer is WebGPU, see [stack](stack.md). Once the first scene is no longer needed for comparing |
| First game: RTS or survival | After milestone 1 |
| Storing `.blend` files: Git LFS or plain git | Before the first hand-made asset |
