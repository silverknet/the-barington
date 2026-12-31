---
paths:
  - "modules/**"
---

# Modules

Copy a sample from `guard/clean/modules`. `npm run check` enforces the shape. `contract.ts` holds read-only types, `index.ts` exports, and everything else is internal.

- **System** (`movement`): has state. Exports one `createX(deps)`.
- **Library** (noise, maths): pure functions, no state, no clock.
- **Data** (unit types, style): facts only, one file per thing, and one file that lists them. A thing may build on one other: `{ ...soldier, health: 120 }`.
- **App:** the only one that creates systems and connects them.

What a thing *is* lives together in one data file. What things *do* lives together in one system. Logic only one unit has is a named ability in its own file.

No classes of our own. Use a create function.

## Systems

- Dependencies are passed in through `deps`, never looked up.
- Commands go in through methods. State comes out as read-only views.
- `step(dt)` advances time in seconds. `dispose()` frees resources.
- Game rules never use the browser or three.js.

## Speed

- Hand out whole arrays, one per value. A list of objects was 35 times slower.
- Read from another module once, before the loop, not once per unit.
- Return the same view every step. Allocate nothing per step.

## Units

- `units` decides which units exist. A unit's number is its index in every module's arrays.
- Skip numbers that are not alive. Numbers are reused, so forget a unit when it dies.
