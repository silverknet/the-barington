---
paths:
  - "modules/**"
---

# Modules

Copy the shape of `modules/movement`. `npm run check` enforces it.

- `contract.ts` holds read-only types. `index.ts` exports the contract and one `createX`. Everything else is internal.
- `createX(deps)` takes one object. Dependencies are passed in, never looked up.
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
