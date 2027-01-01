import type { Camera, Scene } from 'three';
import type { CreatePost } from '@barington/post';
import type { Filter } from '@barington/style';

export type Backend = 'webgl' | 'webgpu';

export interface ScreenDeps {
  readonly canvas: HTMLCanvasElement;
  readonly backend: Backend;
  /** Makes the effects for filters. Without it, or on plain WebGL, pictures stay as they are. */
  readonly createPost?: CreatePost;
}

/** What the latest draw cost. */
export interface ScreenStats {
  readonly drawCalls: number;
  readonly triangles: number;
}

/** The only place that talks to the graphics card. */
export interface Screen {
  /** Settles when drawing is possible. Until then, draw does nothing. */
  readonly ready: Promise<void>;
  /** The backend in use once ready. WebGPU falls back to WebGL where it is missing. */
  readonly backend: Backend;
  /** Width divided by height. */
  readonly aspect: number;
  readonly stats: ScreenStats;
  /** Size in page pixels, and how many device pixels each one gets. */
  resize(width: number, height: number, pixelRatio: number): void;
  /** What happens to every picture from now on. Without a filter they are drawn straight to the canvas. */
  filter(filter?: Filter): void;
  /** The seconds since the previous picture are for effects that need time. */
  draw(scene: Scene, camera: Camera, seconds: number): void;
  dispose(): void;
}
