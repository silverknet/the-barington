import type { Crowd, CrowdDeps } from './contract.ts';
import { createNeighbours } from './neighbours.ts';

/** Metres per second gained or lost in one second. */
const ACCELERATION = 14;
/** How quickly units turn, in radians per second. */
const TURN = 9;
/** Closer than this counts as arrived, in metres. */
const ARRIVED = 0.03;
/** Units slow down for the last bit: this many metres per second for each metre left. */
const BRAKE = 5;
/** Metres of free space at which units start to step aside. */
const SIDESTEP_FROM = 0.8;
/** The widest pair of units there can be, plus the space above. Bigger units need a bigger number. */
const SIGHT = 2;
/** Pushing units apart moves their neighbours, so it is done more than once. */
const ROUNDS = 3;
/** Pairs with more space between them than this, in metres, are left out after the first round. */
const NEARLY_TOUCHING = 0.15;

export function createCrowd({ units }: CrowdDeps): Crowd {
  const { alive } = units;
  const capacity = alive.length;
  const numbers = () => new Float32Array(capacity);
  const x = new Float64Array(capacity), z = new Float64Array(capacity);
  const olderX = new Float64Array(capacity), olderZ = new Float64Array(capacity);
  const velocityX = numbers(), velocityZ = numbers();
  const goalX = new Float64Array(capacity), goalZ = new Float64Array(capacity);
  const lookX = new Float64Array(capacity), lookZ = new Float64Array(capacity);
  const facingX = numbers(), facingZ = numbers();
  const asideX = numbers(), asideZ = numbers();
  const speed = numbers(), top = numbers(), radius = numbers();
  const walks = new Uint8Array(capacity), looks = new Uint8Array(capacity), solid = new Uint8Array(capacity);
  const neighbours = createNeighbours(capacity, SIGHT);
  /** Which of the pairs of neighbours nearly touch. */
  const close = new Int32Array(neighbours.first.length);

  const check = (unit: number) => { if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`); };

  /** Speeds up towards the goal, and a bit to the side where someone is in the way. */
  const walk = (end: number, dt: number) => {
    const most = ACCELERATION * dt;
    for (let i = 0; i < end; i++) {
      olderX[i] = x[i];
      olderZ[i] = z[i];
      if (alive[i] !== 1) continue;
      let wantedX = 0, wantedZ = 0;
      if (walks[i] === 1) {
        const dx = goalX[i] - x[i], dz = goalZ[i] - z[i];
        const left = Math.sqrt(dx * dx + dz * dz);
        if (left < ARRIVED) walks[i] = 0;
        else {
          const pace = Math.min(top[i], left * BRAKE) / left;
          wantedX = dx * pace + asideX[i] * top[i];
          wantedZ = dz * pace + asideZ[i] * top[i];
        }
      }
      let changeX = wantedX - velocityX[i], changeZ = wantedZ - velocityZ[i];
      const change = Math.sqrt(changeX * changeX + changeZ * changeZ);
      if (change > most) { changeX *= most / change; changeZ *= most / change; }
      velocityX[i] += changeX;
      velocityZ[i] += changeZ;
      x[i] += velocityX[i] * dt;
      z[i] += velocityZ[i] * dt;
      asideX[i] = asideZ[i] = 0;
    }
  };

  /** Moves pairs apart that stand inside each other. */
  const separate = (first: Int32Array, second: Int32Array, pairs: number) => {
    let count = 0;
    for (let round = 0; round < ROUNDS; round++) for (let k = 0, all = round === 0 ? pairs : count; k < all; k++) {
      const pair = round === 0 ? k : close[k];
      const a = first[pair], b = second[pair];
      const room = radius[a] + radius[b];
      let dx = x[b] - x[a], dz = z[b] - z[a];
      const square = dx * dx + dz * dz;
      if (round === 0 && square < (room + NEARLY_TOUCHING) * (room + NEARLY_TOUCHING)) close[count++] = pair;
      if (square >= room * room) continue;
      let far = Math.sqrt(square);
      // On exactly the same spot every direction is as good, so take one from the unit number.
      if (far < 1e-6) { dx = Math.cos(a * 2.4); dz = Math.sin(a * 2.4); far = 1; }
      const push = (room - (square < 1e-12 ? 0 : far)) / 2 / far;
      x[a] -= dx * push;
      z[a] -= dz * push;
      x[b] += dx * push;
      z[b] += dz * push;
    }
  };

  /** Everybody passes on the same side, so two that meet do not block each other. */
  const stepAside = (first: Int32Array, second: Int32Array, pairs: number) => {
    for (let pair = 0; pair < pairs; pair++) {
      const a = first[pair], b = second[pair];
      if (walks[a] + walks[b] === 0) continue;
      const dx = x[b] - x[a], dz = z[b] - z[a];
      const far = Math.sqrt(dx * dx + dz * dz) + 1e-6;
      const free = 1 - (far - radius[a] - radius[b]) / SIDESTEP_FROM;
      if (free <= 0) continue;
      const nx = dx / far, nz = dz / far, strength = Math.min(1, free);
      const towardsB = walks[a] * Math.max(0, velocityX[a] * nx + velocityZ[a] * nz) / (top[a] + 1e-6);
      const towardsA = walks[b] * Math.max(0, -velocityX[b] * nx - velocityZ[b] * nz) / (top[b] + 1e-6);
      asideX[a] -= nz * strength * towardsB;
      asideZ[a] += nx * strength * towardsB;
      asideX[b] += nz * strength * towardsA;
      asideZ[b] -= nx * strength * towardsA;
    }
  };

  /** Measures how far everyone really came, and turns them a little. */
  const turn = (end: number, dt: number) => {
    const cos = Math.cos(TURN * dt), sin = Math.sin(TURN * dt), blend = Math.min(1, 12 * dt);
    for (let i = 0; i < end; i++) {
      if (alive[i] !== 1) continue;
      const dx = x[i] - olderX[i], dz = z[i] - olderZ[i];
      speed[i] += (Math.sqrt(dx * dx + dz * dz) / dt - speed[i]) * blend;
      const wantedX = walks[i] === 1 ? velocityX[i] : looks[i] === 1 ? lookX[i] - x[i] : 0;
      const wantedZ = walks[i] === 1 ? velocityZ[i] : looks[i] === 1 ? lookZ[i] - z[i] : 0;
      const length = Math.sqrt(wantedX * wantedX + wantedZ * wantedZ);
      if (length < 0.05) continue;
      const fx = facingX[i], fz = facingZ[i];
      const along = (fx * wantedX + fz * wantedZ) / length, across = fx * wantedZ - fz * wantedX;
      const side = across < 0 ? -sin : sin;
      facingX[i] = along >= cos ? wantedX / length : fx * cos - fz * side;
      facingZ[i] = along >= cos ? wantedZ / length : fx * side + fz * cos;
    }
  };

  return {
    view: { x, z, facingX, facingZ, speed },

    place(command) {
      const { unit } = command;
      check(unit);
      const length = Math.hypot(command.facingX, command.facingZ);
      x[unit] = olderX[unit] = command.x;
      z[unit] = olderZ[unit] = command.z;
      facingX[unit] = command.facingX / length;
      facingZ[unit] = command.facingZ / length;
      top[unit] = command.speed;
      radius[unit] = command.radius;
      velocityX[unit] = velocityZ[unit] = asideX[unit] = asideZ[unit] = speed[unit] = 0;
      walks[unit] = looks[unit] = 0;
      solid[unit] = 1;
    },

    go({ unit, x: toX, z: toZ }) {
      check(unit);
      goalX[unit] = toX;
      goalZ[unit] = toZ;
      walks[unit] = 1;
      looks[unit] = 0;
    },

    stop(unit) {
      check(unit);
      walks[unit] = 0;
    },

    face({ unit, x: toX, z: toZ }) {
      check(unit);
      lookX[unit] = toX;
      lookZ[unit] = toZ;
      looks[unit] = 1;
    },

    makeRoom(unit) {
      check(unit);
      solid[unit] = 0;
    },

    step(dt) {
      const { end } = units;
      walk(end, dt);
      const pairs = neighbours.find(x, z, alive, solid, end);
      separate(neighbours.first, neighbours.second, pairs);
      stepAside(neighbours.first, neighbours.second, pairs);
      turn(end, dt);
    },
  };
}
