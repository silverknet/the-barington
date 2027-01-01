import { Color, type Camera, type Scene } from 'three';
import { luminance, mix, pass, saturation, smoothstep, sqrt, uniform, vec4 } from 'three/tsl';
import { RenderPipeline, WebGPURenderer } from 'three/webgpu';
import type { Filter } from '@barington/style';

/** How bright something looks, from 0 to 1, where shadows end and where lights begin. */
const DARK = 0.12;
const LIGHT = 0.45;
/** Shadows also get a little of their tint on top, so that black gets a colour too. */
const GLOW = 0.05;

export async function createWebGpu(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  return renderer;
}

/** Draws the scene into a picture, and then that picture through a filter. */
export function createFilter(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
  const shadows = uniform(new Color()), lights = uniform(new Color()), glow = uniform(new Color()), vividness = uniform(1);
  const picture = pass(scene, camera), seen = picture.rgb;
  const bright = smoothstep(DARK, LIGHT, sqrt(luminance(seen)));
  const tinted = seen.mul(mix(shadows, lights, bright)).add(glow.mul(bright.oneMinus()));
  const pipeline = new RenderPipeline(renderer, vec4(saturation(tinted, vividness), picture.a));
  const white = new Color(1, 1, 1), tint = new Color();
  /** A tint as strong as asked that makes nothing lighter or darker, so that greys change nothing. */
  const evenly = (colour: string, strength: number) => {
    const { r, g, b } = tint.set(colour), light = Math.max(0.2126 * r + 0.7152 * g + 0.0722 * b, 1e-4);
    return tint.multiplyScalar(1 / light).lerp(white, 1 - strength);
  };

  return {
    set({ shadows: dark, lights: pale, strength, vividness: vivid }: Filter) {
      shadows.value.copy(evenly(dark, strength));
      lights.value.copy(evenly(pale, strength));
      // Only what makes it a colour. A grey tint adds nothing.
      const { r, g, b } = shadows.value, least = Math.min(r, g, b);
      glow.value.setRGB(r - least, g - least, b - least).multiplyScalar(GLOW * strength * 0.2);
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
