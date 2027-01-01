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
  /** Works with perspective cameras. */
  draw(scene: Scene, camera: Camera): void;
  dispose(): void;
}

export type CreatePost = (deps: PostDeps) => Post;
