import { WebGLRenderer, type Camera, type Scene } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { Filter } from '@barington/style';
import type { Backend, Screen, ScreenDeps } from './contract.ts';

interface PictureFilter {
  set(look: Filter): void;
  draw(scene: Scene, camera: Camera): void;
  dispose(): void;
}

export function createScreen({ canvas, backend: wanted }: ScreenDeps): Screen {
  const stats = { drawCalls: 0, triangles: 0 };
  const size = { width: 1, height: 1, pixelRatio: 1 };
  let renderer: WebGLRenderer | WebGPURenderer | undefined;
  let backend: Backend = 'webgl';
  let disposed = false;
  let look: Filter | undefined, filter: PictureFilter | undefined, makeFilter: ((scene: Scene, camera: Camera) => PictureFilter) | undefined;

  const applySize = () => {
    renderer?.setPixelRatio(size.pixelRatio);
    renderer?.setSize(size.width, size.height, false);
  };

  /** Loaded only when asked for, so WebGL players do not download it. */
  const startWebGpu = async (): Promise<WebGPURenderer> => {
    const { createFilter, createWebGpu } = await import('./webgpu.ts');
    const made = await createWebGpu(canvas);
    makeFilter = (scene, camera) => createFilter(made, scene, camera);
    return made;
  };

  const start = async () => {
    const made = wanted === 'webgpu' ? await startWebGpu() : new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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

    filter(wanted) {
      look = wanted;
      if (wanted) filter?.set(wanted);
    },

    draw(scene, camera) {
      if (!renderer) return;
      renderer.info.reset();
      if (look && !filter && makeFilter) {
        filter = makeFilter(scene, camera);
        filter.set(look);
      }
      if (look && filter) filter.draw(scene, camera);
      else renderer.render(scene, camera);
      const { render } = renderer.info;
      stats.drawCalls = 'drawCalls' in render ? render.drawCalls : render.calls;
      stats.triangles = render.triangles;
    },

    dispose() {
      disposed = true;
      filter?.dispose();
      renderer?.dispose();
      renderer = undefined;
    },
  };
}
