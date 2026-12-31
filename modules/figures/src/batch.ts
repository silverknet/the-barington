import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';
import type { Shape } from '@barington/rig';

/** All units that are drawn with the same shape, in one draw call. */
export interface Batch {
  readonly geometry: InstancedBufferGeometry;
  clear(): void;
  add(x: number, z: number, facingX: number, facingZ: number, from: number, to: number, mix: number, team: number, own: number): void;
  /** Hands everything that was added to the graphics card. Returns how many units that is. */
  send(): number;
}

export function createBatch(shape: Shape, capacity: number): Batch {
  const geometry = new InstancedBufferGeometry();
  const count = shape.bones.length;
  /** Bone, material and light of each point. */
  const facts = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    facts[i * 3] = shape.bones[i];
    facts[i * 3 + 1] = shape.materials[i];
    facts[i * 3 + 2] = shape.light[i];
  }
  const place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const pose = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const own = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(shape.points), 3));
  geometry.setAttribute('facts', new BufferAttribute(facts, 3));
  geometry.setAttribute('place', place);
  geometry.setAttribute('pose', pose);
  geometry.setAttribute('own', own);
  geometry.setIndex(new BufferAttribute(Uint16Array.from(shape.triangles), 1));
  const places = place.array, poses = pose.array, owns = own.array;
  let used = 0;

  return {
    geometry,
    clear() { used = 0; },

    add(x, z, facingX, facingZ, from, to, mix, team, character) {
      owns[used] = character;
      const at = used++ * 4;
      places[at] = x;
      places[at + 1] = z;
      places[at + 2] = facingX;
      places[at + 3] = facingZ;
      poses[at] = from;
      poses[at + 1] = to;
      poses[at + 2] = mix;
      poses[at + 3] = team;
    },

    send() {
      geometry.instanceCount = used;
      for (const attribute of [place, pose, own]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, used * attribute.itemSize);
        attribute.needsUpdate = used > 0;
      }
      return used;
    },
  };
}
