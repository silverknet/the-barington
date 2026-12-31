# Now

Built: the module checks in `guard/`, and the first picture: 2,000 walking units in the browser, on WebGL and WebGPU.

- `npm run dev` starts it. Add `?backend=webgpu&units=5000` to the address to compare.
- `npm run measure` compares both on this machine. It takes under a minute, opens windows, and stops by itself if the computer is hot or busy. Add a number for another unit count.

Not there yet: units walk through each other, the walk is a simple bounce, and soldier and colours are placeholders.

One test is red until the renderer is chosen: `draws with webgpu` expects 1 draw call, but three.js always adds a second one on WebGPU to convert colours.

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
| WebGL or WebGPU renderer, which also sets the shader language | Measured, see [stack](stack.md). Recommended: WebGL |
| First game: RTS or survival | After milestone 1 |
| Storing `.blend` files: Git LFS or plain git | Before the first hand-made asset |
