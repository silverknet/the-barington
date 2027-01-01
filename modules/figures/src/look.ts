import { Color, DataArrayTexture, DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGBAFormat, Vector4 } from 'three';
import { attribute, cameraPosition, dot, float, int, ivec2, mix, normalize, positionGeometry, positionWorld, reflect, select, smoothstep, texture, textureLoad, uniform, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import { MeshPhongNodeMaterial } from 'three/webgpu';
import { colourOf } from '@barington/colour';
import type { Grain, Material } from '@barington/materials';
import { drawPattern } from '@barington/patterns';
import type { Light } from '@barington/style';
import type { FiguresDeps } from './contract.ts';

const PATTERN_SIZE = 128;
/** Numbers per bone in the table of poses, and pixels when four numbers share one. */
const PIXELS_PER_BONE = 3;
/** How much the smallest and the biggest unit differ, and the darkest and the lightest. */
const SIZE_VARIES = 0.12;
const SHADE_VARIES = 0.3;
/** Share of the strength of the sun that reaches flat ground, because it stands at an angle. */
const SUN_ON_GROUND = 0.72;

type Paint = Pick<FiguresDeps, 'palette' | 'paintBox'>;

interface Look {
  readonly material: MeshPhongNodeMaterial;
  /** Changes what metal reflects. */
  shine(light: Light): void;
  paint(colours: Paint): void;
  dispose(): void;
}

/** Every generated pattern in one stack, so all materials fit in a single draw call. */
function createPatterns(grains: readonly Grain[]): DataArrayTexture {
  const pixels = new Uint8Array(PATTERN_SIZE * PATTERN_SIZE * grains.length);
  grains.forEach((kind, layer) => {
    const { values } = drawPattern({ kind, size: PATTERN_SIZE });
    for (let i = 0; i < values.length; i++) pixels[layer * values.length + i] = Math.round(values[i] * 255);
  });
  const stack = new DataArrayTexture(pixels, PATTERN_SIZE, PATTERN_SIZE, grains.length);
  stack.format = RedFormat;
  stack.wrapS = stack.wrapT = RepeatWrapping;
  stack.magFilter = LinearFilter;
  // Smaller copies for units further away. They fade to an even grey, so nothing flickers.
  stack.minFilter = LinearMipmapLinearFilter;
  stack.generateMipmaps = true;
  stack.anisotropy = 4;
  stack.needsUpdate = true;
  return stack;
}

/** One material for all figures. It bends the skeleton, colours the parts and lets metal reflect the sky. */
export function createLook({ rig, materials, palette, paintBox, light: start }: Pick<FiguresDeps, 'rig' | 'materials' | 'palette' | 'paintBox' | 'light'>): Look {
  const list: readonly Material[] = Object.values(materials);
  const grains = [...new Set(list.map(({ grain }) => grain))];
  const patterns = createPatterns(grains);
  const width = rig.boneCount * PIXELS_PER_BONE;
  const table = new DataTexture(Float32Array.from(rig.poses), width, rig.poses.length / 4 / width, RGBAFormat, FloatType);
  table.needsUpdate = true;

  // Facts per material, looked up once per point.
  const paints = list.map(({ shine }) => new Vector4(0, 0, 0, shine)), teamColours = palette.teams.map(() => new Color());
  const colours = uniformArray<'vec4'>(paints, 'vec4');
  const surfaces = uniformArray<'vec4'>(list.map(({ grain, grainSize, grainDepth, team }) => new Vector4(grains.indexOf(grain), 1 / grainSize, grainDepth, team ? 1 : 0)), 'vec4');
  const teams = uniformArray<'color'>(teamColours, 'color');
  const sky = uniform(new Color()), highSky = uniform(new Color()), ground = uniform(new Color()), sun = uniform(new Color()), grass = new Color();
  let light = start;
  const setLight = (next: Light) => {
    light = next;
    const { sun: direct, sunStrength, above, ambientStrength } = next;
    sun.value.set(direct).multiplyScalar(sunStrength);
    sky.value.set(above);
    // Higher up, the sky is darker and its colour deeper.
    highSky.value.copy(sky.value).multiply(sky.value).multiplyScalar(0.5 * ambientStrength);
    sky.value.multiplyScalar(ambientStrength);
    ground.value.copy(sun.value).multiplyScalar(SUN_ON_GROUND).add(sky.value).multiply(grass);
  };
  const setPaint = ({ palette: { ground: field, teams: flags }, paintBox: box }: Paint) => {
    const mixed = new Color();
    list.forEach(({ colour }, i) => { const { r, g, b } = mixed.set(colourOf(colour, box)); paints[i].set(r, g, b, paints[i].w); });
    teamColours.forEach((colour, team) => { colour.set(flags[team] ?? colour); });
    // Metal mirrors the ground in its own colour.
    grass.set(field);
    setLight(light);
  };
  setPaint({ palette, paintBox });

  const place = attribute<'vec4'>('place', 'vec4'), pose = attribute<'vec4'>('pose', 'vec4'), facts = attribute<'vec3'>('facts', 'vec3'), own = attribute<'float'>('own', 'float');

  // Each point follows one bone, which is a mix of two rows in the table.
  const first = int(facts.x).mul(PIXELS_PER_BONE);
  const line = (index: number) => mix(textureLoad(table, ivec2(first.add(index), int(pose.x))), textureLoad(table, ivec2(first.add(index), int(pose.y))), pose.z);
  const point = vec4(positionGeometry, 1);
  const bent = vec3(dot(line(0), point), dot(line(1), point), dot(line(2), point)).mul(own.mul(SIZE_VARIES).add(1 - SIZE_VARIES / 2));
  const turned = vec3(bent.x.mul(place.w).add(bent.z.mul(place.z)), bent.y, bent.z.mul(place.w).sub(bent.x.mul(place.z)));

  const paint = colours.element(int(facts.y)), surface = surfaces.element(int(facts.y));
  // Shade has nothing to do with size, so big knights are not always the dark ones.
  const shade = own.mul(7.31).fract().mul(SHADE_VARIES).add(1 - SHADE_VARIES / 2);
  const colour = varying(vec4(mix(paint.rgb, paint.rgb.mul(teams.element(int(pose.w))), surface.w).mul(shade), paint.a));
  const grain = varying(vec4(surface.xyz, facts.z));
  const onBody = varying(positionGeometry);

  // The pattern lies flat on the side of the body it faces.
  const side = onBody.dFdx().cross(onBody.dFdy()).abs();
  const flat = select(side.y.greaterThan(side.x.max(side.z)), onBody.xz, select(side.x.greaterThan(side.z), onBody.zy, onBody.xy));
  const relief = texture(patterns, flat.mul(grain.y)).depth(int(grain.x.add(0.5))).r.sub(0.5).mul(grain.z);
  const lit = grain.w, shine = colour.a;

  const material = new MeshPhongNodeMaterial();
  material.positionNode = vec3(turned.x.add(place.x), turned.y, turned.z.add(place.y));
  material.flatShading = true;
  const tone = colour.rgb.mul(relief.mul(1.3).add(1));
  material.colorNode = tone.mul(lit).mul(shine.mul(-0.85).add(1));

  // Metal mirrors a simple sky: dark ground, a bright horizon, and deeper blue higher up.
  const across = positionWorld.dFdx().cross(positionWorld.dFdy()).normalize();
  const eye = normalize(cameraPosition.sub(positionWorld));
  const normal = across.mul(select(across.dot(eye).lessThan(0), float(-1), float(1)));
  const bumpy = normalize(normal.add(vec3(relief.mul(0.5), relief.mul(-0.3), relief.mul(0.4))));
  const up = reflect(eye.negate(), bumpy).y;
  const horizon = smoothstep(0.55, 0, up.sub(0.12).abs());
  const above = mix(sky, highSky, smoothstep(0.1, 0.95, up));
  const mirrored = mix(ground.mul(0.13), above, smoothstep(-0.2, 0.15, up)).add(sun.mul(horizon.mul(0.165)));
  material.emissiveNode = mirrored.mul(tone).mul(shine).mul(lit).mul(0.765);
  material.specularNode = vec3(shine).mul(lit).mul(relief.mul(0.8).add(0.8));
  material.shininessNode = float(38);

  return {
    material,
    shine: setLight,
    paint: setPaint,
    dispose() {
      material.dispose();
      table.dispose();
      patterns.dispose();
    },
  };
}
