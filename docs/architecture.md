# Architecture

All code lives in `modules/`. `npm run check` enforces everything here. [modules/movement](../modules/movement) is the template to copy.

## A module

```
modules/<name>/
  package.json      name, and the modules and libraries it may use
  tsconfig.json     shared settings, plus "dom" if it needs the browser
  budget.json       performance budget, required if it runs every step
  src/contract.ts   types only, all read-only
  src/index.ts      always two lines: the contract and one create function
  src/*.ts          internals, invisible to other modules
  test/*.test.ts    tests through the contract
```

## The API standard

- `createX(deps)` takes one object and returns a type from the contract. Dependencies are passed in, never looked up.
- `step(dt)` advances time, in seconds. `dispose()` frees resources. Leave out what a module does not need.
- Commands go in through methods. State comes out as read-only views.
- Game rules never use the browser or three.js, so they run and are tested in Node.

## Fast contracts

Reading 2,000 units through a contract costs the same as direct access (0.0013 ms). Returning one object per unit costs about 35 times more. So:

- Hand out whole arrays, one per value. Index `i` is the same unit in every array.
- Read what you need from another module once, before the loop. Reading `units.end` inside the loop made a movement step four times slower.
- Return the same view every step. Never copy or allocate per step.

## Units

`units` alone decides which units exist and gives each a number. Every other module stores its own data about a unit at that index, and skips numbers that are not alive. A freed number is reused, so a module that remembers another unit must drop it when that unit dies.

## Workflow

1. **Define:** write the contract, budget and tests. They must fail.
2. **Approve:** Martin reads them and runs `npm run approve`.
3. **Build** until `npm run check` is green, without touching approved files.

A new way to cheat goes into `guard/cheats.ts` as a failing test before it is fixed.
