# Now

Built: the module checks in `guard/` and two modules, `units` and `movement`. No graphics yet.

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
| Art direction | Martin names two or three reference games |
| WebGL or WebGPU renderer, which also sets the shader language | Test 2,000 animated units in both |
| First game: RTS or survival | After milestone 1 |
| Storing `.blend` files: Git LFS or plain git | Before the first hand-made asset |
