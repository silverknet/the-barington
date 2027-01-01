import { Color, DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Scene, Vector3 } from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import type { Light } from '@barington/style';
import type { Stage, StageDeps } from './contract.ts';

const FIELD_OF_VIEW = 35;
/** Direction from what the camera looks at to the camera, one metre long. */
const HEIGHT = 0.6;
const BACK = 0.8;
/** Things on this layer cast shadows, but the camera does not see them. */
const SHADOWS_ONLY = 1;
const SHADOW_PIXELS = 2048;
/** Metres around the middle of the view that have shadows, per metre of distance to the camera. */
const SHADOW_SHARE = 0.75;
const SMALLEST_SHADOW = 14;
const LARGEST_SHADOW = 110;

export function createStage({ screen, palette, light, surface, reach }: StageDeps): Stage {
  const scene = new Scene();
  scene.background = new Color(palette.sky);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, screen.aspect, 0.5, 900);
  // Just far enough back that the corners nearest to the camera are in the picture.
  const distance = reach * 1.08 * (BACK + Math.max(HEIGHT, 1 / screen.aspect) / Math.tan((FIELD_OF_VIEW * Math.PI) / 360));
  camera.position.set(0, distance * HEIGHT, distance * BACK);
  camera.lookAt(0, 0, 0);
  scene.fog = new Fog(palette.sky, distance * 1.6, distance * 5);

  const sun = new DirectionalLight(), ambient = new HemisphereLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.layers.enable(SHADOWS_ONLY);
  scene.add(sun, sun.target, ambient);
  const shine = (now: Light) => {
    sun.color.set(now.sun);
    sun.intensity = now.sunStrength;
    ambient.color.set(now.above);
    ambient.groundColor.set(now.below);
    ambient.intensity = now.ambientStrength;
  };
  shine(light);

  const controls = surface && new MapControls(camera, surface);
  if (controls) {
    controls.enableDamping = true;
    controls.maxPolarAngle = 1.45;
    controls.zoomToCursor = true;
    controls.minDistance = 4;
    controls.maxDistance = distance * 2.5;
  }
  const middle = new Vector3();
  /** From the ground up to the sun, one metre long. */
  const towardsSun = new Vector3(-0.5, 0.72, 0.48).normalize();

  /** Keeps the shadows sharp by spreading them only over what the camera looks at. */
  const aimSun = () => {
    if (controls) middle.copy(controls.target);
    const half = Math.min(LARGEST_SHADOW, Math.max(SMALLEST_SHADOW, camera.position.distanceTo(middle) * SHADOW_SHARE));
    // Moving in whole pixels keeps the edges of shadows from crawling.
    const pixel = (half * 2) / SHADOW_PIXELS;
    middle.set(Math.round(middle.x / pixel) * pixel, 0, Math.round(middle.z / pixel) * pixel);
    sun.target.position.copy(middle);
    sun.position.copy(middle).addScaledVector(towardsSun, 150);
    const lens = sun.shadow.camera;
    if (lens.right === half) return;
    lens.left = lens.bottom = -half;
    lens.right = lens.top = half;
    lens.near = 10;
    lens.far = 300;
    lens.updateProjectionMatrix();
  };

  return {
    camera,
    shine,
    add(object) { scene.add(object); },

    addShadows(object) {
      object.traverse((part) => part.layers.set(SHADOWS_ONLY));
      scene.add(object);
    },

    moveCamera() {
      controls?.update();
      if (camera.aspect !== screen.aspect) {
        camera.aspect = screen.aspect;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      aimSun();
    },

    draw(seconds) { screen.draw(scene, camera, seconds); },

    dispose() {
      controls?.dispose();
      sun.dispose();
    },
  };
}
