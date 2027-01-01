import { Group, Mesh } from 'three';
import { chance } from '@barington/chance';
import type { Figures, FiguresDeps } from './contract.ts';
import { createBatch, type Batch } from './batch.ts';
import { createLook } from './look.ts';

/** Height of a figure in metres, and how far its limbs and cape can reach from its centre. */
const TALL = 2.1;
const REACH = 2.2;
/** Shadows can fall into the picture from this far outside it, in metres. */
const SHADOW_REACH = 6;
/** Figures that look taller than this many pixels get the finer version. */
const NEAR_FROM = 190;
const MIDDLE_FROM = 46;
/** One number per use of chance. */
const LOOKS = 31;

export function createFigures({ units, places, poses, teams, palette, paintBox, light, rig, materials }: FiguresDeps): Figures {
  const { alive } = units;
  const capacity = alive.length;
  const look = createLook({ rig, materials, palette, paintBox, light });
  const near = createBatch(rig.near, capacity), middle = createBatch(rig.middle, capacity), far = createBatch(rig.far, capacity), shade = createBatch(rig.far, capacity);
  const object = new Group(), shadows = new Group();
  const meshOf = ({ geometry }: Batch) => {
    const mesh = new Mesh(geometry, look.material);
    // Every figure is somewhere else, so three.js cannot know what is in the picture. We leave units out ourselves.
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  };
  object.add(meshOf(near), meshOf(middle), meshOf(far));
  const caster = meshOf(shade);
  caster.castShadow = true;
  shadows.add(caster);

  const olderX = new Float64Array(capacity), olderZ = new Float64Array(capacity), newerX = new Float64Array(capacity), newerZ = new Float64Array(capacity);
  const olderFacingX = new Float32Array(capacity), olderFacingZ = new Float32Array(capacity), newerFacingX = new Float32Array(capacity), newerFacingZ = new Float32Array(capacity);
  const known = new Uint8Array(capacity);
  /** Decides the size and shade of a unit, from 0 to 1. */
  const own = Float32Array.from(alive, (_, unit) => chance(unit, 0, LOOKS));
  const shown = { near: 0, middle: 0, far: 0 };

  return {
    object,
    shadows,
    shown,

    step() {
      const { end } = units;
      const { x, z, facingX, facingZ } = places;
      for (let i = 0; i < end; i++) {
        const isNew = known[i] === 0;
        known[i] = alive[i];
        olderX[i] = isNew ? x[i] : newerX[i];
        olderZ[i] = isNew ? z[i] : newerZ[i];
        olderFacingX[i] = isNew ? facingX[i] : newerFacingX[i];
        olderFacingZ[i] = isNew ? facingZ[i] : newerFacingZ[i];
        newerX[i] = x[i];
        newerZ[i] = z[i];
        newerFacingX[i] = facingX[i];
        newerFacingZ[i] = facingZ[i];
      }
    },

    update({ between, camera, height }) {
      const { end } = units;
      const { from, to, mix } = poses;
      const view = camera.matrixWorldInverse.elements;
      const slopeY = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, slopeX = slopeY * camera.aspect;
      // How much further from the middle a figure may be when only its edge is in the picture.
      const edgeX = Math.sqrt(1 + slopeX * slopeX), edgeY = Math.sqrt(1 + slopeY * slopeY);
      const pixels = (height * TALL) / (2 * slopeY);
      near.clear();
      middle.clear();
      far.clear();
      shade.clear();
      for (let i = 0; i < end; i++) {
        if (alive[i] !== 1 || known[i] !== 1) continue;
        const px = olderX[i] + (newerX[i] - olderX[i]) * between, pz = olderZ[i] + (newerZ[i] - olderZ[i]) * between;
        const vx = view[0] * px + view[4] + view[8] * pz + view[12];
        const vy = view[1] * px + view[5] + view[9] * pz + view[13];
        const depth = -(view[2] * px + view[6] + view[10] * pz + view[14]);
        const outside = Math.max(Math.abs(vx) - depth * slopeX, 0) / edgeX;
        const above = Math.max(Math.abs(vy) - depth * slopeY, 0) / edgeY;
        const beside = Math.max(outside, above, camera.near - depth);
        if (beside > SHADOW_REACH) continue;
        const fx = olderFacingX[i] + (newerFacingX[i] - olderFacingX[i]) * between, fz = olderFacingZ[i] + (newerFacingZ[i] - olderFacingZ[i]) * between;
        const length = Math.sqrt(fx * fx + fz * fz) + 1e-9;
        shade.add(px, pz, fx / length, fz / length, from[i], to[i], mix[i], teams[i], own[i]);
        if (beside > REACH) continue;
        const tall = pixels / Math.max(depth, 0.1);
        const batch = tall > NEAR_FROM ? near : tall > MIDDLE_FROM ? middle : far;
        batch.add(px, pz, fx / length, fz / length, from[i], to[i], mix[i], teams[i], own[i]);
      }
      shown.near = near.send();
      shown.middle = middle.send();
      shown.far = far.send();
      shade.send();
    },

    shine: look.shine,
    paint: look.paint,

    dispose() {
      for (const { geometry } of [near, middle, far, shade]) geometry.dispose();
      look.dispose();
    },
  };
}
