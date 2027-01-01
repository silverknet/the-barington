import { Color, DirectionalLight, DynamicDrawUsage, Fog, HemisphereLight, InstancedMesh, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three';
import type { Light, Palette } from '@barington/style';
import type { Render, RenderDeps } from './contract.ts';
import { createSoldier } from './soldier.ts';

/** Metres from the centre that shadows and ground reach. */
const FIELD = 80;
/** How quickly units turn, in radians per second. */
const TURN = 10;
/** Bounces per second and their height in metres. */
const BOUNCE = 9;
const BOUNCE_HEIGHT = 0.14;

function createField(palette: Palette, light: Light): Scene {
  const scene = new Scene();
  scene.background = new Color(palette.sky);
  scene.fog = new Fog(palette.sky, 110, 260);

  const ground = new Mesh(new PlaneGeometry(FIELD * 8, FIELD * 8).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: palette.ground }));
  ground.receiveShadow = true;

  const sun = new DirectionalLight(light.sun, light.sunStrength);
  sun.position.set(-50, 70, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  const { camera } = sun.shadow;
  camera.left = camera.bottom = -FIELD;
  camera.right = camera.top = FIELD;
  camera.near = 1;
  camera.far = 220;

  scene.add(ground, sun, new HemisphereLight(light.above, light.below, light.ambientStrength));
  return scene;
}

export function createRender({ units, positions, screen, palette, light }: RenderDeps): Render {
  const { alive } = units;
  const capacity = alive.length;
  const scene = createField(palette, light);
  const camera = new PerspectiveCamera(35, 1, 1, 400);
  camera.position.set(0, 62, 74);
  camera.lookAt(0, 0, 4);

  const soldiers = new InstancedMesh(createSoldier(), new MeshLambertMaterial({ vertexColors: true }), capacity);
  soldiers.instanceMatrix.setUsage(DynamicDrawUsage);
  soldiers.castShadow = true;
  // three.js measures the group only once, so units that walk away from there would vanish.
  soldiers.frustumCulled = false;
  const teams = palette.teams.map((team) => new Color(team));
  teams.forEach((colour, team) => { for (let i = team; i < capacity; i += teams.length) soldiers.setColorAt(i, colour); });
  scene.add(soldiers);

  const matrices = soldiers.instanceMatrix.array;
  const olderX = new Float32Array(capacity);
  const olderZ = new Float32Array(capacity);
  const newerX = new Float32Array(capacity);
  const newerZ = new Float32Array(capacity);
  const facingX = new Float32Array(capacity);
  const facingZ = new Float32Array(capacity).fill(1);
  const known = new Uint8Array(capacity);
  let time = 0;
  let stepLength = 0;

  return {
    step(dt) {
      const { end } = units;
      const { x, z } = positions;
      // The most a unit can turn in this step, worked out once for all units.
      const cos = Math.cos(TURN * dt);
      const sin = Math.sin(TURN * dt);
      time += dt;
      stepLength = dt;
      for (let i = 0; i < end; i++) {
        const isNew = known[i] === 0;
        known[i] = alive[i];
        olderX[i] = isNew ? x[i] : newerX[i];
        olderZ[i] = isNew ? z[i] : newerZ[i];
        newerX[i] = x[i];
        newerZ[i] = z[i];
        const dx = newerX[i] - olderX[i];
        const dz = newerZ[i] - olderZ[i];
        const distance = Math.sqrt(dx * dx + dz * dz);
        if (distance === 0) continue;
        const wantedX = dx / distance;
        const wantedZ = dz / distance;
        const x0 = facingX[i];
        const z0 = facingZ[i];
        if (x0 * wantedX + z0 * wantedZ >= cos) {
          facingX[i] = wantedX;
          facingZ[i] = wantedZ;
        } else {
          const side = x0 * wantedZ - z0 * wantedX < 0 ? -sin : sin;
          facingX[i] = x0 * cos - z0 * side;
          facingZ[i] = x0 * side + z0 * cos;
        }
      }
    },

    draw(between) {
      const { end } = units;
      const now = time + stepLength * between;
      for (let i = 0, m = 0; i < end; i++, m += 16) {
        const size = alive[i];
        const dx = newerX[i] - olderX[i];
        const dz = newerZ[i] - olderZ[i];
        const walks = dx !== 0 || dz !== 0;
        const fx = facingX[i] * size;
        const fz = facingZ[i] * size;
        matrices[m] = fz;
        matrices[m + 2] = -fx;
        matrices[m + 5] = size;
        matrices[m + 8] = fx;
        matrices[m + 10] = fz;
        matrices[m + 12] = olderX[i] + dx * between;
        matrices[m + 13] = walks ? Math.abs(Math.sin(now * BOUNCE + i)) * BOUNCE_HEIGHT : 0;
        matrices[m + 14] = olderZ[i] + dz * between;
        matrices[m + 15] = 1;
      }
      soldiers.count = end;
      soldiers.instanceMatrix.needsUpdate = true;
      if (camera.aspect !== screen.aspect) {
        camera.aspect = screen.aspect;
        camera.updateProjectionMatrix();
      }
      // Nothing in this simple picture needs to know the time.
      screen.draw(scene, camera, 0);
    },

    dispose() {
      soldiers.geometry.dispose();
      soldiers.dispose();
    },
  };
}
