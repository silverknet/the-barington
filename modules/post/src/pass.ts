import { HalfFloatType, LinearFilter, NoBlending, RenderTarget, RGBAFormat, type Blending, type RenderTargetOptions } from 'three';
import { NodeMaterial, QuadMesh, type Node, type WebGPURenderer } from 'three/webgpu';

/** A picture to draw into, which has room for light that is brighter than white. */
export function createPicture(options: RenderTargetOptions = {}): RenderTarget {
  return new RenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...options });
}

/** Works something out for every pixel of a picture. */
export interface Pass {
  /** Without a picture it draws onto the canvas. */
  draw(picture: RenderTarget | null): void;
  dispose(): void;
}

export function createPass(renderer: WebGPURenderer, colour: Node<'vec4'>, blending: Blending = NoBlending): Pass {
  const material = new NodeMaterial();
  material.fragmentNode = colour;
  material.blending = blending;
  material.transparent = blending !== NoBlending;
  material.depthTest = material.depthWrite = false;
  const quad = new QuadMesh(material);
  return {
    draw(picture) {
      renderer.setRenderTarget(picture);
      quad.render(renderer);
    },
    dispose() { material.dispose(); },
  };
}

export interface Size {
  readonly width: number;
  readonly height: number;
}
