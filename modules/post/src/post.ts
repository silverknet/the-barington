import { ColorManagement, DepthTexture, FloatType, NoToneMapping, type Camera, type Scene } from 'three';
import { float, fract, luminance, max, min, mix, screenCoordinate, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Vector2, type Node } from 'three/webgpu';
import type { Filter } from '@barington/style';
import type { Post, PostDeps } from './contract.ts';
import { createEye } from './eye.ts';
import { createFocus } from './focus.ts';
import { createGlow } from './glow.ts';
import { createOcclusion } from './occlusion.ts';
import { createPass, createPicture, type Pass } from './pass.ts';
import { createTable } from './table.ts';

/** What is left of the light in the corners with the strongest vignette. */
const DARKEST_CORNER = 0.15;
/** How far apart red and blue are at the sides with the strongest fringe, as a share of the picture. */
const WIDEST_FRINGE = 0.012;
/** How much the strongest grain changes a pixel. */
const ROUGHEST_GRAIN = 0.16;
/** Pictures less high than this have grain of one pixel. On sharper screens it grows along, or nobody would see it. */
const GRAIN_HEIGHT = 1100;

export function createPost({ renderer, filter: first }: PostDeps): Post {
  const depth = new DepthTexture(1, 1, FloatType), picture = createPicture({ samples: renderer.samples, depthBuffer: true, depthTexture: depth }), light = picture.texture;
  const eye = createEye(depth), table = createTable();
  /** Made when they are first needed. */
  const made: { glow?: ReturnType<typeof createGlow>; occlusion?: ReturnType<typeof createOcclusion>; focus?: ReturnType<typeof createFocus> } = {};
  /** The last step, for every set of effects that was ever on together. */
  const endings = new Map<string, Pass>();
  /** Samples of depth in each pixel. WebGL keeps only one of them. */
  const samples = 'isWebGPUBackend' in renderer.backend ? renderer.samples : 1;
  const strengths = { glow: uniform(0), occlusion: uniform(0), sharpness: uniform(0), fringe: uniform(0), vignette: uniform(0), grain: uniform(0) };
  const step = uniform(new Vector2()), moment = uniform(0), coarse = uniform(1), size = new Vector2();
  let filter = first, pictures = 0, baked: Filter['colours'] | undefined;

  const noise = (place: Node<'vec2'>, seed: Node<'float'>) => fract(sin(place.dot(vec2(12.9898, 78.233)).add(seed.mul(37.719))).mul(43758.5453));

  /** What the shade in corners leaves of the light. */
  const shade = (open: Node<'float'>) => mix(float(1), open, strengths.occlusion);

  /** Takes light from the picture, puts all effects that are on together, and turns it into what the screen shows. */
  const createEnding = (on: ReadonlySet<string>): Pass => {
    const here = uv(), fromMiddle = here.sub(0.5), seen = (place: Node<'vec2'>): Node<'vec3'> => texture(light, place).rgb;
    const open = on.has('occlusion') && made.occlusion ? shade(made.occlusion.openAt(here, eye.distanceAt(here))).toVar() : float(1);
    let colour: Node<'vec3'> = seen(here);
    if (on.has('fringe')) {
      const away = fromMiddle.mul(fromMiddle.dot(fromMiddle)).mul(strengths.fringe).mul(WIDEST_FRINGE * 4);
      colour = vec3(seen(here.add(away)).r, colour.g, seen(here.sub(away)).b);
    }
    if (on.has('sharpness')) {
      // Contrast adaptive sharpening, by AMD: less where there is much contrast already, so that no edge gets a rim.
      const around = [vec2(step.x, 0), vec2(step.x.negate(), 0), vec2(0, step.y), vec2(0, step.y.negate())].map((way) => seen(here.add(way)).toVar()), [a, b, c, d] = around;
      const least = min(colour, min(min(a, b), min(c, d))), most = max(colour, max(max(a, b), max(c, d))), share = sqrt(least.div(max(most, 1e-4)).clamp(0, 1)).mul(strengths.sharpness).mul(-0.19);
      colour = a.add(b).add(c).add(d).mul(share).add(colour).div(share.mul(4).add(1)).max(0);
    }
    if (on.has('occlusion')) colour = colour.mul(open);
    if (on.has('focus') && made.focus) colour = made.focus.mixInto(colour, here, open, samples);
    if (on.has('glow') && made.glow) colour = colour.add(made.glow.at(here).mul(strengths.glow));
    if (on.has('vignette')) colour = colour.mul(mix(1, DARKEST_CORNER, smoothstep(0.3, 1.15, fromMiddle.length().mul(2)).mul(strengths.vignette)));
    let shown = table.show(colour);
    if (on.has('grain')) {
      const place = screenCoordinate.xy.div(coarse).floor(), rough = noise(place, moment).add(noise(place, moment.add(0.5))).sub(1);
      // Film is rough in the middle tones, and clean in black and white.
      shown = shown.add(rough.mul(strengths.grain).mul(ROUGHEST_GRAIN).mul(luminance(shown).mul(luminance(shown).oneMinus()).mul(3).add(0.15)));
    }
    // Less than one step of brightness, which hides the bands in soft skies.
    return createPass(renderer, vec4(shown.add(noise(screenCoordinate.xy, float(0)).sub(0.5).div(255)), 1));
  };

  return {
    set(next) { filter = next; },

    draw(scene: Scene, camera: Camera, seconds: number) {
      const { colours, glow, occlusion, focus, lens } = filter, { toneMapping, outputColorSpace } = renderer, before = renderer.getRenderTarget();
      // Sliders can change many times before the next picture.
      if (colours !== baked) table.set(baked = colours);
      renderer.getDrawingBufferSize(size);
      picture.setSize(size.x, size.y);
      step.value.set(1 / size.x, 1 / size.y);
      coarse.value = Math.max(1, size.y / GRAIN_HEIGHT);
      moment.value = ++pictures % 1024;
      const amounts = { glow: glow.strength, occlusion: occlusion.strength, focus: focus.blur, sharpness: lens.sharpness, fringe: lens.fringe, vignette: lens.vignette, grain: lens.grain };
      const on = new Set(Object.entries(amounts).filter(([, amount]) => amount > 0).map(([name]) => name));
      for (const [name, strength] of Object.entries(strengths)) strength.value = new Map(Object.entries(amounts)).get(name) ?? 0;

      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      // From here on we work out colours ourselves, down to the last one.
      renderer.toneMapping = NoToneMapping;
      renderer.outputColorSpace = ColorManagement.workingColorSpace;
      eye.look(camera);
      if (on.has('occlusion')) (made.occlusion ??= createOcclusion(renderer, eye)).draw({ width: size.x, height: size.y }, occlusion);
      if (on.has('focus')) (made.focus ??= createFocus(renderer, eye, light)).draw({ width: size.x, height: size.y }, focus, seconds, on.has('occlusion') ? (place) => made.occlusion ? shade(made.occlusion.roughlyOpenAt(place)) : float(1) : undefined);
      if (on.has('glow')) (made.glow ??= createGlow(renderer, light)).draw({ width: size.x, height: size.y }, glow);
      const key = [...on].join();
      let ending = endings.get(key);
      if (!ending) endings.set(key, ending = createEnding(on));
      ending.draw(null);
      renderer.toneMapping = toneMapping;
      renderer.outputColorSpace = outputColorSpace;
      renderer.setRenderTarget(before);
    },

    dispose() {
      for (const one of [picture, depth, table, ...endings.values(), ...Object.values(made)]) one.dispose();
    },
  };
}
