import type { Camera, Scene } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { Filter } from '@barington/style';

export interface PostDeps {
  readonly renderer: WebGPURenderer;
  readonly filter: Filter;
}

/** Draws a scene into a picture, and that picture with its effects onto the screen. An effect at 0 costs nothing. */
export interface Post {
  /** Takes effect at the next draw. */
  set(filter: Filter): void;
  /** Works with perspective cameras. The seconds since the previous picture move what needs time, such as the focus. */
  draw(scene: Scene, camera: Camera, seconds: number): void;
  dispose(): void;
}

export type CreatePost = (deps: PostDeps) => Post;
