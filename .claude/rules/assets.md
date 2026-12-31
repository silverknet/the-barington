---
paths:
  - "{art,tools}/**"
---

# Assets

- **One owner:** a script in `tools/` or a hand-made `.blend` in `art/`, never both. When Martin takes over an asset, delete its script.
- **One style:** colours, sizes and budgets come from the `style` data module. The asset build writes a JSON copy for Blender, never edited by hand. Build models from the shared parts, and add a part when one is missing.
- **Few materials:** share them across assets so the game can draw them together.
- **Textures:** made by our generator. Procedural Blender materials are lost on export.
- **Export:** use `export_extras=True` to keep custom properties. `gltf-transform optimize` merges named objects unless joining and flattening are off.
- **Done:** within budget, and checked side by side with the other assets at game distance.
- **Live Blender (MCP):** commit first. Save anything worth keeping as a script or a `.blend`.
