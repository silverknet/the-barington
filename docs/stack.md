# Stack

A new dependency needs a row here with a reason.

| Choice | Why | Reconsider if |
|---|---|---|
| Desktop browser | Fastest loop, shared as a link | A game needs an app store or console |
| TypeScript for all code, with Vite | Typed, fast reload | A module is measured too slow: rewrite its internals in Rust |
| Python, only inside Blender | The only language Blender's scripting supports | |
| Facts in TypeScript, not JSON | Names and typos are checked, and you can click through. The asset build writes a JSON copy for Blender | Non-programmers or modders need to edit them |
| Shared systems and one file per unit type | See below | Most units turn out to need unique logic |
| three.js | Full control in readable code, no editor-owned state | We keep rebuilding engine features |
| Own collision and movement | Lighter and fully ours (numbers below) | We need ragdolls, debris, vehicles or stacked objects: add Rapier |
| Blender 5.3 | Modelling and level editing, scriptable without opening it | |
| Node's own test runner | Runs TypeScript directly, no extra dependency | |
| oxc-parser | Reads code for our module checks. typescript-eslint does not support TypeScript 7 yet | |
| glTF Transform | Compresses and checks exported models | |

## Why one file per unit type

Two open-source RTS games, 0 A.D. and OpenRA, also keep unit facts apart from logic. But their units build on many levels: to understand one, you read about 6 files in 0 A.D. and 13 definitions in OpenRA. So ours build on at most one other. Classes and a full entity component system were rejected as harder to read and debug for a small team.

The weak spot is logic that only one unit has. It goes in a named ability with its own file.

## Why no physics engine yet

Crowd test on the M4, December 2026. Milliseconds per step, range of two noisy runs:

| Units | Own grid | Rapier 2D | Rapier 3D |
|---|---|---|---|
| 2,000 | 0.5–1.1 | 1.3–2.5 | 2.2–4.7 |
| 5,000 | 2.0–3.2 | 3.3–5.1 | 5.3–8.3 |

Our grid was less exact at 5,000 units: 18 pairs overlapped by more than 10%, Rapier 3D had none. Rapier 3D also adds about 1.2 MB compressed.
