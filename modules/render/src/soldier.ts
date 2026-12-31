import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paints a part in one shade of grey. The team colour tints it when drawn. */
function shade(part: BufferGeometry, brightness: number): BufferGeometry {
  const { r, g, b } = new Color(brightness, brightness, brightness);
  const flat = part.index ? part.toNonIndexed() : part;
  const count = flat.getAttribute('position').count;
  flat.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

/** A simple figure of 1.8 metres, standing on the ground and facing +z. One geometry, so one draw call. */
export function createSoldier(): BufferGeometry {
  return mergeGeometries([
    shade(new CylinderGeometry(0.2, 0.34, 1.05, 6).translate(0, 0.72, 0), 1),
    shade(new BoxGeometry(0.4, 0.2, 0.34).translate(0, 0.1, 0), 0.25),
    shade(new IcosahedronGeometry(0.21, 0).translate(0, 1.42, 0), 1.6),
    shade(new CylinderGeometry(0.02, 0.24, 0.24, 6).translate(0, 1.64, 0), 0.35),
    shade(new BoxGeometry(0.05, 2, 0.05).translate(0.36, 1.05, 0.12), 0.3),
    shade(new BoxGeometry(0.44, 0.56, 0.07).translate(-0.2, 0.85, 0.32), 0.7),
  ]);
}
