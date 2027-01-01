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
| WebGPU, with WebGL 2 where it is missing | Faster drawing, and one shader language for both (numbers below) | Players' computers turn out to lack it |
| Own collision and movement | Lighter and fully ours (numbers below) | We need ragdolls, debris, vehicles or stacked objects: add Rapier |
| Blender 5.3 | Modelling and level editing, scriptable without opening it | |
| Node's own test runner | Runs TypeScript directly, no extra dependency | |
| oxc-parser | Reads code for our module checks. typescript-eslint does not support TypeScript 7 yet | |
| Playwright | Tests and measures the game in the Chrome that is already installed | |
| glTF Transform | Compresses and checks exported models | |

## Why one file per unit type

Two open-source RTS games, 0 A.D. and OpenRA, also keep unit facts apart from logic. But their units build on many levels: to understand one, you read about 6 files in 0 A.D. and 13 definitions in OpenRA. So ours build on at most one other. Classes and a full entity component system were rejected as harder to read and debug for a small team.

The weak spot is logic that only one unit has. It goes in a named ability with its own file.

## WebGL or WebGPU

Walking units with shadows at 2880 × 1800 on the M4, December 2026. Milliseconds, range of two runs of `npm run measure`:

| Units | Our code, WebGL | Our code, WebGPU | Uncapped frame, WebGL | Uncapped frame, WebGPU |
|---|---|---|---|---|
| 2,000 | 0.4–0.6 | 1.0–1.5 | 4.2–5.0 | 1.7–2.0 |
| 10,000 | 0.9 | 1.9 | 4.9–8.2 | 3.1–5.8 |
| 40,000 | 2.5 | 3.5–3.6 | 13.6–14.0 | 12.1–13.6 |

A frame at 60 fps may take 16.7. "Our code" is processor time, including three.js. "Uncapped" is the average frame with no limit on the frame rate.

Fighting knights with skeletons, shadows and generated materials, same computer and size. Two rounds of `npm run measure battle 2000`:

| 2,000 knights | Our code | Uncapped frame |
|---|---|---|
| WebGPU | 1.9–2.2 | 3.8 |
| The same code in a browser without WebGPU | 1.5–2.1 | 11.2–11.7 |

Measured before charges, blood and sparks. With those, the painted ground and the filter, our code shows 1.7–2.0 at 60 fps, and an uncapped frame took 4.1–4.2 in an invisible window.

Decided: WebGPU, 70 to 30. This is a base for several games, it draws more in the same time, and three.js runs the same shaders on WebGL 2 where WebGPU is missing. The price is about 1 ms more processor time. Not tested: other computers.

## How the knights are drawn

- **Skeletons on the graphics card:** all poses are worked out once, when the model loads, and stored in a texture. A unit is only a place, a direction and two rows in that texture. So 2,000 skeletons cost 4 draw calls, but limbs cannot react freely, such as a foot that finds a slope.
- **Three versions of the model:** about 4,300, 1,400 and 400 triangles, chosen by height on the screen.
- **Each point follows one bone:** right for armour plates. Soft bodies, such as animals, need more.

## How blood and sparks are drawn

- **Written once:** our code stores where and when a drop began. The graphics card works out its flight, its landing and its stain from that, so 65,536 of them are one draw call and cost our code nothing after their first frame.
- **Room for the newest:** they share one ring, and the oldest stains fade before they are replaced. With 200 knights the whole battle fits, with 2,000 the last 20 seconds or more.
- **A new effect is one file** in the `effects` module, as long as it flies, falls, glows or stains. Smoke and dust that float need an addition to the shader.

## How the ground is made

One green with brown spots, and brush strokes that only make them lighter. At the edge of a spot one colour runs into the other, with no third. Two patterns in two sizes each do all of it, on two triangles.

## How colours work

See [colour](colour.md).

## How the picture is finished

- **Three modules:** `grading` is the maths of colour and runs without a browser, `post` draws the effects, and `style` holds the values. The `tuner` module shows any values as a panel, so another game can tune its own.
- **Colour costs one lookup per pixel,** however much is switched on. Exposure, temperature, tints, vividness, contrast, view, gamma and curves are baked into one small table, in about 20 ms after a change.
- **Like Blender:** the views Standard, AgX and Filmic and all contrasts give Blender's own colours, because a test compares them with numbers from Blender. ACES is a close fit, and Neutral is the formula of Khronos. One difference: our curves bend the finished picture, Blender's bend the light before the view.
- **Our own passes instead of those of three.js:** they share work, and each effect that is off costs nothing. Glow, occlusion (GTAO), focus, sharpness, colour fringe, dark corners and grain.
- **The focus follows by itself,** like a camera in the hand: on what fills the middle, with a small swing. So on a field seen from above, the sharp part lies around the middle, equally blurred above and below. It moves the same at every frame rate.
- **Blur is worked out in a small picture** of about 480 rows, so it costs and looks about the same on every screen. What is near becomes a soft veil over what is sharp, and nothing sharp gets a rim. Reading depth is the slow part of every such effect, while gathering the light is cheap.
- **Light is not an effect:** the sun and the coloured ambient light are in the scene, and armour reflects them.
- **Without post effects** the battle is drawn straight to the screen. They need the WebGPU renderer, which also runs without WebGPU.

What each adds to an uncapped frame with 2,000 knights, 2,880 by 1,800 pixels, on the M4, January 2027. Milliseconds, and a frame at 60 fps may take 16.7:

| Glow | Occlusion | Focus | Sharpness | Fringe, corners and grain |
|---|---|---|---|---|
| 0.5 | 1.3 | 1.1 | 0.2 | 0.2 |

The battle with its usual effects took 6.8, and 4.2 without any, before the focus was on by default. The focus was measured alone in a test scene of the same size, where the version before it took 1.9.

## Why no physics engine yet

Crowd test on the M4, December 2026. Milliseconds per step, range of two noisy runs:

| Units | Own grid | Rapier 2D | Rapier 3D |
|---|---|---|---|
| 2,000 | 0.5–1.1 | 1.3–2.5 | 2.2–4.7 |
| 5,000 | 2.0–3.2 | 3.3–5.1 | 5.3–8.3 |

Our grid was less exact at 5,000 units: 18 pairs overlapped by more than 10%, Rapier 3D had none. Rapier 3D also adds about 1.2 MB compressed.
