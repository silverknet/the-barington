import { WebGLRenderer } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { Backend, Screen, ScreenDeps } from './contract.ts';

/** Loaded only when asked for, so WebGL players do not download it. */
async function createWebGpu(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
  const { WebGPURenderer } = await import('three/webgpu');
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  return renderer;
}

export function createScreen({ canvas, backend: wanted }: ScreenDeps): Screen {
  const stats = { drawCalls: 0, triangles: 0 };
  const size = { width: 1, height: 1, pixelRatio: 1 };
  let renderer: WebGLRenderer | WebGPURenderer | undefined;
  let backend: Backend = 'webgl';
  let disposed = false;

  const applySize = () => {
    renderer?.setPixelRatio(size.pixelRatio);
    renderer?.setSize(size.width, size.height, false);
  };

  const start = async () => {
    const made = wanted === 'webgpu' ? await createWebGpu(canvas) : new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (disposed) return made.dispose();
    if ('backend' in made && 'isWebGPUBackend' in made.backend) backend = 'webgpu';
    made.shadowMap.enabled = true;
    // Counted by hand, because the automatic count leaves out shadows.
    made.info.autoReset = false;
    renderer = made;
    applySize();
  };

  return {
    ready: start(),
    get backend() { return backend; },
    get aspect() { return size.width / size.height; },
    stats,

    resize(width, height, pixelRatio) {
      size.width = width;
      size.height = height;
      size.pixelRatio = pixelRatio;
      applySize();
    },

    draw(scene, camera) {
      if (!renderer) return;
      renderer.info.reset();
      renderer.render(scene, camera);
      const { render } = renderer.info;
      stats.drawCalls = 'drawCalls' in render ? render.drawCalls : render.calls;
      stats.triangles = render.triangles;
    },

    dispose() {
      disposed = true;
      renderer?.dispose();
      renderer = undefined;
    },
  };
}
