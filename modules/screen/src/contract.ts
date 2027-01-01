import type { Camera, Scene } from 'three';
import type { Filter } from '@barington/style';

export type Backend = 'webgl' | 'webgpu';

export interface ScreenDeps {
  readonly canvas: HTMLCanvasElement;
  readonly backend: Backend;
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
  /** Colours every picture from now on, or leaves them as they are without a look. Plain WebGL always leaves them. */
  filter(look?: Filter): void;
  draw(scene: Scene, camera: Camera): void;
  dispose(): void;
}
