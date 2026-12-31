# Assets

## Ownership

Every asset has one owner:

- **Script:** built by Python in `tools/`. Rebuilt freely, never edited by hand.
- **Hand:** a `.blend` in `art/`. Scripts export it but never change it.

Assets start as scripts. When Martin wants to refine one, save it to `art/` and delete its script.

## Pipeline

Script or `.blend` → headless Blender export → glTF Transform → `public/gen/` → the game reloads it.

- Custom properties such as `collider` and `spawn` reach the game as glTF `extras`. Export with `export_extras=True`.
- Procedural Blender materials do not survive export. Use plain values or image textures.
- `gltf-transform optimize` merges named objects by default. Turn off joining and flattening for models the game looks up by name.
- The build fails when an asset exceeds its budget.

## Style system

1. **Style file** in `data/`: palette, roughness levels, bevel sizes, scale, texture density, triangle budgets.
2. **Texture generator:** recipes such as wood, stone and soil. Style file plus seed gives an image. Blender and the game use the same images.
3. **Parts kit:** Python functions such as `wall()`, `roof()` and `rock()` that read the style file. Build assets from these, and add a part when one is missing.
4. **Shared materials:** as few as possible across all assets, so the game can draw them together.
5. **Contact sheet:** each build renders every asset side by side at game camera distance. Check it before calling an asset done.

## Live Blender connection (MCP)

For exploring, rough layouts and batch edits in an open scene. It runs AI-written code without guards, so commit first. Anything worth keeping becomes a script or a hand-owned `.blend`.
