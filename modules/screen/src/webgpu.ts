import { Color, type Camera, type Scene } from 'three';
import { luminance, mix, pass, saturation, smoothstep, sqrt, uniform, vec4 } from 'three/tsl';
import { RenderPipeline, WebGPURenderer } from 'three/webgpu';
import type { Filter } from '@barington/style';

/** How bright something looks, from 0 to 1, where shadows end and where lights begin. */
const DARK = 0.12;
const LIGHT = 0.45;

export async function createWebGpu(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  return renderer;
}

/** Draws the scene into a picture, and then that picture through a filter. */
export function createFilter(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
  const shadows = uniform(new Color()), lights = uniform(new Color()), vividness = uniform(1);
  const picture = pass(scene, camera), seen = picture.rgb;
  const light = luminance(seen);
  // Added, not multiplied: grass has almost no blue, and a multiple of nothing is nothing.
  const tinted = seen.add(mix(shadows, lights, smoothstep(DARK, LIGHT, sqrt(light))).mul(light)).max(0);
  const pipeline = new RenderPipeline(renderer, vec4(saturation(tinted, vividness), picture.a));
  const tint = new Color();
  /** What a tint adds to something of brightness one. It makes nothing lighter or darker, so a grey tint adds nothing. */
  const shiftOf = (colour: string, strength: number) => {
    const { r, g, b } = tint.set(colour), light = Math.max(0.2126 * r + 0.7152 * g + 0.0722 * b, 1e-4);
    return tint.multiplyScalar(1 / light).addScalar(-1).multiplyScalar(strength);
  };

  return {
    set({ shadows: dark, lights: pale, strength, vividness: vivid }: Filter) {
      shadows.value.copy(shiftOf(dark, strength));
      lights.value.copy(shiftOf(pale, strength));
      vividness.value = vivid;
    },

    draw(scene: Scene, camera: Camera) {
      picture.scene = scene;
      picture.camera = camera;
      pipeline.render();
    },

    dispose() {
      picture.dispose();
      pipeline.dispose();
    },
  };
}
