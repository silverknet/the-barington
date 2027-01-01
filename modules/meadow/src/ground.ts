import { BufferAttribute, BufferGeometry, Color, Mesh, Vector3 } from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { chance } from '@barington/chance';
import type { MeadowMap } from './map.ts';

/** Metres between two lines of the grid where the action is. Further out every step is this many times the one before, up to the end of the world. */
const CELL = 2.4;
const GROWS = 1.13;
const END = 1100;
/** How far corners stray from the grid, as a share of a cell. */
const STRAYS = 0.27;
/** Triangles seem to tilt by up to this many metres per metre, but only to the light. Units stand on a flat floor. */
const TILTS = 0.13;
/** How much lighter or darker a triangle may be. */
const SHADES = 0.05;
/** Colours are picked from up to this many metres beside a triangle, so that patches blend into each other. */
const MIXES = 5;
/** One number per use of chance. */
const SIDEWAYS = 71;
const FORWARDS = 72;
const TILT_X = 73;
const TILT_Z = 74;
const SHADE = 75;
const SPLIT = 76;
const EAST = 77;
const SOUTH = 78;

interface Corner {
  readonly x: number;
  readonly z: number;
}

/** Where the lines of the grid are, from one end of the world to the other. */
function linesOf(reach: number): number[] {
  const lines = [0];
  for (let at = 0, step = CELL; at < END; step *= at > reach ? GROWS : 1) { at += step; lines.push(at); }
  return [...lines.slice(1).reverse().map((at) => -at), ...lines];
}

/** A number from -1 to 1. */
const either = (a: number, b: number, use: number) => chance(a, b, use) * 2 - 1;

/** A floor of flat triangles that are all a bit different. */
export function createGround(map: MeadowMap, reach: number) {
  const lines = linesOf(reach), last = lines.length - 1;
  const roomAt = (line: number) => Math.min(lines[Math.min(line + 1, last)] - lines[Math.min(line, last - 1)], lines[Math.max(line, 1)] - lines[Math.max(line - 1, 0)]);
  const cornerAt = (column: number, row: number): Corner => ({
    x: lines[column] + either(column, row, SIDEWAYS) * STRAYS * roomAt(column),
    z: lines[row] + either(column, row, FORWARDS) * STRAYS * roomAt(row),
  });

  const size = last * last * 2 * 9;
  const points = new Float32Array(size), normals = new Float32Array(size), colours = new Float32Array(size);
  const colour = new Color(), normal = new Vector3();
  let at = 0;
  const add = (a: Corner, b: Corner, c: Corner) => {
    const x = (a.x + b.x + c.x) / 3 + either(at, 0, EAST) * MIXES, z = (a.z + b.z + c.z) / 3 + either(at, 0, SOUTH) * MIXES;
    map.colourAt(x, z, colour).multiplyScalar(1 + either(at, 0, SHADE) * SHADES);
    normal.set(either(at, 0, TILT_X) * TILTS, 1, either(at, 0, TILT_Z) * TILTS).normalize();
    for (const corner of [a, b, c]) {
      points.set([corner.x, 0, corner.z], at);
      normal.toArray(normals, at);
      colour.toArray(colours, at);
      at += 3;
    }
  };
  for (let row = 0; row < last; row++) for (let column = 0; column < last; column++) {
    const a = cornerAt(column, row), b = cornerAt(column + 1, row), c = cornerAt(column + 1, row + 1), d = cornerAt(column, row + 1);
    // Cut in either direction, so that no lines run through the whole field.
    if (chance(column, row, SPLIT) < 0.5) { add(a, d, c); add(a, c, b); } else { add(a, d, b); add(b, d, c); }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  const ground = new Mesh(geometry, new MeshLambertNodeMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  return ground;
}
