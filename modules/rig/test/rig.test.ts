import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Bone, BufferGeometry, Float32BufferAttribute, Group, Matrix4, QuaternionKeyframeTrack, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack } from 'three';
import { bakeRig } from '@barington/rig';

/** An arm of two bones. The second one starts one metre up. The hand is a point at two metres. */
function arm() {
  const shoulder = new Bone(), elbow = new Bone();
  shoulder.name = 'shoulder'; elbow.name = 'elbow'; elbow.position.y = 1; shoulder.add(elbow);
  const root = new Group();
  root.userData = { walkSpeed: 1.5, runSpeed: 3.5, lands: 'lift=0.4', repeats: 'wave' };
  root.add(shoulder);
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton([shoulder, elbow]);
  for (const name of ['near', 'middle', 'far']) {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 2, 0], 3));
    shape.setAttribute('uv', new Float32BufferAttribute([3, 0.75, 3, 0.75, 5, 0], 2));
    shape.setAttribute('skinIndex', new Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], 4));
    shape.setAttribute('skinWeight', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    shape.setIndex([0, 1, 2]);
    const mesh = new SkinnedMesh(shape);
    mesh.name = name;
    root.add(mesh);
    mesh.bind(skeleton, new Matrix4());
  }
  const quarter = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2).toArray();
  const wave = new AnimationClip('wave', 1, [new QuaternionKeyframeTrack('elbow.quaternion', [0, 0.5, 1], [0, 0, 0, 1, ...quarter, 0, 0, 0, 1])]);
  const lift = new AnimationClip('lift', 0.5, [new VectorKeyframeTrack('shoulder.position', [0, 0.5], [0, 0, 0, 0, 3, 0])]);
  return { scene: root, animations: [wave, lift] };
}

/** Where the hand is in one row of the table. */
function hand({ poses, boneCount, near }: ReturnType<typeof bakeRig>, row: number): number[] {
  const bone = near.bones[2] ?? NaN, start = (row * boneCount + bone) * 12;
  const [x, y, z] = [near.points[6], near.points[7], near.points[8]].map(Number);
  return [0, 4, 8].map((line) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => poses[start + line + i] ?? NaN);
    return Number(((a ?? NaN) * (x ?? NaN) + (b ?? NaN) * (y ?? NaN) + (c ?? NaN) * (z ?? NaN) + (d ?? NaN)).toFixed(3)) + 0;
  });
}

test('every movement has its own rows, 30 per second', () => {
  const { clips, poses, boneCount } = bakeRig(arm());
  assert.equal(boneCount, 2);
  assert.deepEqual(clips, [{ name: 'wave', start: 0, rows: 30, seconds: 1, repeats: true, lands: 0 }, { name: 'lift', start: 30, rows: 16, seconds: 0.5, repeats: false, lands: 0.4 }]);
  assert.equal(poses.length, 46 * 2 * 12);
});

test('the rows move the points like the skeleton does', () => {
  const rig = bakeRig(arm());
  assert.deepEqual(hand(rig, 0), [0, 2, 0]);
  assert.deepEqual(hand(rig, 15), [-1, 1, 0]);
  assert.deepEqual(hand(rig, 30), [0, 2, 0]);
  assert.deepEqual(hand(rig, 45), [0, 5, 0]);
});

test('reads the shape, its materials and its light', () => {
  const { near, middle, far } = bakeRig(arm());
  for (const shape of [near, middle, far]) {
    assert.deepEqual(Array.from(shape.points), [0, 0, 0, 0, 1, 0, 0, 2, 0]);
    assert.deepEqual(Array.from(shape.bones), [0, 0, 1]);
    assert.deepEqual(Array.from(shape.materials), [3, 3, 5]);
    // glTF counts texture coordinates from the top
    assert.deepEqual(Array.from(shape.light), [0.25, 0.25, 1]);
    assert.deepEqual(Array.from(shape.triangles), [0, 1, 2]);
  }
});

test('passes on the facts the movements were made with', () => {
  const { walkSpeed, runSpeed } = bakeRig(arm());
  assert.deepEqual([walkSpeed, runSpeed], [1.5, 3.5]);
});

test('a model may have no blows at all', () => {
  const { scene, animations } = arm();
  scene.userData = { walkSpeed: 1.5, runSpeed: 3.5, repeats: 'wave' };
  assert.deepEqual(bakeRig({ scene, animations }).clips.map(({ lands }) => lands), [0, 0]);
});

test('says what is wrong with a model it cannot use', () => {
  const { scene, animations } = arm();
  scene.remove(...scene.children.filter(({ name }) => name === 'far'));
  assert.throws(() => bakeRig({ scene, animations }), /far/);
});
