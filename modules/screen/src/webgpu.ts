import { WebGPURenderer } from 'three/webgpu';

export async function createWebGpu(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  return renderer;
}
