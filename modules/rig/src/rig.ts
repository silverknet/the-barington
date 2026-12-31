import { AnimationMixer, LoopOnce, Matrix4, Object3D, SkinnedMesh, type AnimationClip } from 'three';
import type { BakeRig, Clip, Shape } from './contract.ts';

const ROWS_PER_SECOND = 30;

function meshNamed(scene: Object3D, name: string): SkinnedMesh {
  const found = scene.getObjectByName(name);
  if (!(found instanceof SkinnedMesh)) throw new Error(`the model has no version named ${name}`);
  return found;
}

/** A fact written on any object in the file. */
function factIn(scene: Object3D, name: string): unknown {
  let value: unknown;
  scene.traverse(({ userData }) => { value ??= userData[name]; });
  return value;
}

function numberIn(scene: Object3D, name: string): number {
  const value = factIn(scene, name);
  if (typeof value !== 'number') throw new Error(`the model does not say its ${name}`);
  return value;
}

function shapeOf({ geometry }: SkinnedMesh): Shape {
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), joints = geometry.getAttribute('skinIndex');
  const count = position.count;
  const points = new Float32Array(count * 3);
  const bones = new Uint8Array(count), materials = new Uint8Array(count), light = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    points[i * 3] = position.getX(i);
    points[i * 3 + 1] = position.getY(i);
    points[i * 3 + 2] = position.getZ(i);
    bones[i] = joints.getX(i);
    materials[i] = Math.round(uv.getX(i));
    // Blender counts from the bottom, glTF from the top.
    light[i] = 1 - uv.getY(i);
  }
  return { points, bones, materials, light, triangles: Uint16Array.from(geometry.index?.array ?? []) };
}

export const bakeRig: BakeRig = ({ scene, animations }) => {
  const [near, middle, far] = ['near', 'middle', 'far'].map((name) => meshNamed(scene, name));
  if (!near || !middle || !far) throw new Error('the model needs three versions');
  const { skeleton, bindMatrix } = near;
  const boneCount = skeleton.bones.length;
  const repeating = String(factIn(scene, 'repeats')).split(',');
  // Written like "swing=0.5,thrust=0.44".
  const landing = new Map(String(factIn(scene, 'lands')).split(',').map((blow) => { const [name = '', moment] = blow.split('='); return [name, Number(moment)]; }));

  const clips: Clip[] = [];
  let start = 0;
  for (const { name, duration } of animations) {
    const repeats = repeating.includes(name);
    const rows = Math.round(duration * ROWS_PER_SECOND) + (repeats ? 0 : 1);
    clips.push({ name, start, rows, seconds: duration, repeats, lands: landing.get(name) ?? 0 });
    start += rows;
  }

  const poses = new Float32Array(start * boneCount * 12);
  const mixer = new AnimationMixer(scene);
  const matrix = new Matrix4(), back = new Matrix4();
  const bake = (animation: AnimationClip, clip: Clip) => {
    const action = mixer.clipAction(animation).setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    for (let row = 0; row < clip.rows; row++) {
      action.reset().play();
      mixer.setTime(Math.min(row / ROWS_PER_SECOND, clip.seconds));
      scene.updateMatrixWorld(true);
      back.copy(near.matrixWorld).invert();
      skeleton.bones.forEach((bone, i) => {
        const inverse = skeleton.boneInverses[i];
        if (!inverse) return;
        const e = matrix.copy(back).multiply(bone.matrixWorld).multiply(inverse).multiply(bindMatrix).elements;
        const at = ((clip.start + row) * boneCount + i) * 12;
        for (let line = 0; line < 3; line++) for (let column = 0; column < 4; column++) poses[at + line * 4 + column] = e[column * 4 + line] ?? 0;
      });
    }
    action.stop();
  };
  animations.forEach((animation, i) => { const clip = clips[i]; if (clip) bake(animation, clip); });

  return { near: shapeOf(near), middle: shapeOf(middle), far: shapeOf(far), clips, poses, boneCount, walkSpeed: numberIn(scene, 'walkSpeed'), runSpeed: numberIn(scene, 'runSpeed') };
};
