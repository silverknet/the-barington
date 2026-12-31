# Architecture

Planned layout. Create folders when they are first needed.

```
src/sim/      game rules, movement, collision, pathfinding
src/render/   three.js: scene, camera, materials, instancing
src/app/      browser entry: game loop, input, UI, debug display
data/         style, unit stats, budgets
tools/        texture generator, Blender scripts, asset build
art/          hand-made .blend files
public/gen/   generated models and textures, not committed
```

## Dependencies

- `sim` imports only itself and `data`.
- `render` reads `sim` and never writes to it.
- `app` connects them. Player input reaches `sim` as commands.
- `tools` may read `data`. The game never imports `tools`.

## Simulation

- Runs at a fixed timestep. The renderer interpolates between steps.
- All randomness comes from a seeded generator, so a run can be replayed from its seed and commands.
- Units live in flat typed arrays, not one object each.
- No allocation per unit per step.

## Testing

- `sim`: tests in Node over many steps, including a time limit at 2,000 units.
- `render`: screenshots and performance numbers from a real browser.
