import { WebGLRenderer } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { Post } from '@barington/post';
import type { Filter } from '@barington/style';
import type { Backend, Screen, ScreenDeps } from './contract.ts';

export function createScreen({ canvas, backend: wanted, createPost }: ScreenDeps): Screen {
  const stats = { drawCalls: 0, triangles: 0 };
  const size = { width: 1, height: 1, pixelRatio: 1 };
  let renderer: WebGLRenderer | WebGPURenderer | undefined;
  let backend: Backend = 'webgl';
  let disposed = false;
  let look: Filter | undefined, post: Post | undefined, makePost: ((filter: Filter) => Post) | undefined;

  const applySize = () => {
    renderer?.setPixelRatio(size.pixelRatio);
    renderer?.setSize(size.width, size.height, false);
  };

  /** Loaded only when asked for, so WebGL players do not download it. */
  const startWebGpu = async (): Promise<WebGPURenderer> => {
    const { createWebGpu } = await import('./webgpu.ts');
    const made = await createWebGpu(canvas);
    if (createPost) makePost = (filter) => createPost({ renderer: made, filter });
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
      if (wanted) post?.set(wanted);
    },

    draw(scene, camera, seconds) {
      if (!renderer) return;
      renderer.info.reset();
      if (look && makePost) post ??= makePost(look);
      if (look && post) post.draw(scene, camera, seconds);
      else renderer.render(scene, camera);
      const { render } = renderer.info;
      stats.drawCalls = 'drawCalls' in render ? render.drawCalls : render.calls;
      stats.triangles = render.triangles;
    },

    dispose() {
      disposed = true;
      post?.dispose();
      renderer?.dispose();
      renderer = undefined;
    },
  };
}
