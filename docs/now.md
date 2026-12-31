# Now

Built: the module checks in `guard/`, and two scenes in the browser. `npm run dev` starts both:

- `/battle.html`: two armies of knights with skeletons, five movements and generated materials. They fight without walking through each other. Add `?units=2000` for more. Drag to move, right-drag to turn, scroll to zoom.
- `/`: 2,000 simple walking units, on WebGL and WebGPU. Add `?backend=webgpu&units=5000` to compare.

Commands:

- `npm run assets` builds the models with Blender, after a change in `tools/`. The built model is in the repo, and a test fails when it is older than its recipe.
- `npm run measure battle 2000` measures the battle, `npm run measure 2000` the simple units. Each takes about a minute, opens windows, and stops if the computer is hot or busy.

Not there yet: the look is a placeholder, knights fight without formations or orders, and there are no trees or shrubs.

One test is red until Martin decides: `draws with webgpu` expects 1 draw call and 12 triangles, but three.js always adds one of each on WebGPU to convert colours.

## Next for the checks

- Run the budget tests one at a time. Now they share the computer with every other test, so the crowd budget sometimes fails at 1.1 to 1.5 ms, while the same step takes 0.6 ms alone. Waits for Martin's approval.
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
| Art direction | Martin names two or three reference games |
| Dropping plain WebGL from `screen` | The renderer is WebGPU, see [stack](stack.md). Martin approves the changed test |
| First game: RTS or survival | After milestone 1 |
| Storing `.blend` files: Git LFS or plain git | Before the first hand-made asset |
