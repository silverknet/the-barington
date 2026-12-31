import { chance } from '@barington/chance';
import type { Crowd, CrowdDeps } from './contract.ts';
import { createNeighbours, isLess } from './neighbours.ts';

/** Metres per second gained or lost in one second. */
const ACCELERATION = 9;
/** The fastest turn, in radians per second, and how much slower it gets when the turn is nearly done. */
const TURN = 9;
const EASE = 12;
/** Closer than this counts as arrived, in metres. */
const ARRIVED = 0.05;
/** Units slow down in time: this many metres per second for each metre left. */
const BRAKE = 5;
/** Metres of free space at which units start to walk around someone. */
const SIDESTEP_FROM = 0.8;
/** Pushing units apart moves their neighbours, so it is done more than once. */
const ROUNDS = 2;
/** Only pairs with less space between them than this, in metres, can touch after one step. */
const NEARLY_TOUCHING = 0.2;
/** Nobody shuffles along by centimetres: a unit stops below the first speed and starts above the second. */
const STOPS_BELOW = 0.15;
const STARTS_ABOVE = 0.4;
/** After waiting for someone in front, people take a moment to set off again. Seconds, half of it differs per unit. */
const HESITATES = 1;
/** How crowded it must feel before a unit steps aside, and when it is content again. */
const CROWDED = 0.45;
const CONTENT = 0.12;
/** Metres per second when making room for others. */
const SHUFFLE = 0.8;
/** How far a unit turns away from its goal to get around someone, in radians. */
const DETOUR = 1.25;
/** How much a walking unit gives way is 1. Those who stand give way less, and those who rush the least. */
const STANDS_FIRM = 0.08;
const BARGES = 0.02;
/** A shove loses this share of its speed per second, and is over below this speed. */
const SHOVE_FADES = 6;
const SHOVE_OVER = 0.05;

/** One number per use of chance. */
const HESITATION = 51;
const DIRECTION = 52;

export function createCrowd({ units }: CrowdDeps): Crowd {
  const { alive } = units;
  const capacity = alive.length;
  const numbers = () => new Float32Array(capacity);
  const x = new Float64Array(capacity), z = new Float64Array(capacity);
  const olderX = new Float64Array(capacity), olderZ = new Float64Array(capacity);
  const goalX = new Float64Array(capacity), goalZ = new Float64Array(capacity);
  const lookX = new Float64Array(capacity), lookZ = new Float64Array(capacity);
  const velocityX = numbers(), velocityZ = numbers(), wantedX = numbers(), wantedZ = numbers();
  /** Direction to the goal, metres left, and which way it goes around others: -1 is all left, 1 is all right. */
  const headX = numbers(), headZ = numbers(), left = numbers(), detour = numbers(), blocked = numbers();
  /** How hard others press on its free space, and from where. */
  const pressX = numbers(), pressZ = numbers();
  const facingX = numbers(), facingZ = numbers(), speed = numbers(), ahead = numbers();
  const top = numbers(), radius = numbers(), space = numbers(), rush = numbers();
  /** Metres per second it flies after a shove. */
  const shoveX = numbers(), shoveZ = numbers(), shoved = new Uint8Array(capacity);
  const walks = new Uint8Array(capacity), looks = new Uint8Array(capacity), solid = new Uint8Array(capacity);
  /** Seconds until it sets off again, and how easily it is pushed aside. */
  const pause = numbers(), gives = numbers();
  const moves = new Uint8Array(capacity), yields = new Uint8Array(capacity);
  const neighbours = createNeighbours(capacity);
  /** The widest unit, the fastest, and the most free space anyone wants, so nobody looks further than needed. */
  let widest = 0, fastest = 0, roomiest = 0;
  /** Which of the pairs of neighbours nearly touch. */
  const close = new Int32Array(neighbours.first.length);
  let closeCount = 0;
  /** Pairs that may have to wait for each other: their number, the direction from first to second, and the metres of free space between. */
  const near = new Int32Array(close.length), nearX = new Float32Array(close.length), nearZ = new Float32Array(close.length), nearFree = new Float32Array(close.length);
  let nearCount = 0;

  const check = (unit: number) => { if (alive[unit] !== 1) throw new Error(`unit ${unit} is not alive`); };

  const findGoals = (end: number) => {
    for (let i = 0; i < end; i++) {
      olderX[i] = x[i];
      olderZ[i] = z[i];
      pressX[i] = pressZ[i] = blocked[i] = 0;
      if (walks[i] !== 1 || alive[i] !== 1) continue;
      const dx = goalX[i] - x[i], dz = goalZ[i] - z[i];
      const far = Math.sqrt(dx * dx + dz * dz);
      left[i] = far;
      if (far < ARRIVED) { walks[i] = 0; continue; }
      headX[i] = dx / far;
      headZ[i] = dz / far;
    }
  };

  /** Someone stands in the free space of a unit. */
  const press = (unit: number, nx: number, nz: number, amount: number) => {
    const hard = Math.min(1, amount);
    pressX[unit] -= nx * hard;
    pressZ[unit] -= nz * hard;
  };

  /** Looks for a way around unit b. */
  const avoid = (a: number, b: number, nx: number, nz: number, free: number) => {
    const inFront = headX[a] * nx + headZ[a] * nz;
    // Those that walk the same way are not in the way.
    const counts = isLess(0.4, inFront) * isLess(velocityX[b] * headX[a] + velocityZ[b] * headZ[a], top[a] * 0.5);
    const side = headX[a] * nz - headZ[a] * nx;
    // Everybody passes on the same side when someone is straight ahead, so two that meet do not block each other.
    blocked[a] += counts * (1 - 2 * isLess(-0.05, side)) * inFront * (1 - Math.max(0, free) / SIDESTEP_FROM);
  };

  const lookAround = (pairs: number) => {
    const { first, second } = neighbours;
    nearCount = closeCount = 0;
    // The pairs of one unit come after each other, so its own values are read once.
    let a = -1, ax = 0, az = 0, radiusA = 0, spaceA = 0, walkA = 0, topA = 0;
    for (let pair = 0; pair < pairs; pair++) {
      const b = second[pair];
      if (first[pair] !== a) { a = first[pair]; ax = x[a]; az = z[a]; radiusA = radius[a]; spaceA = space[a]; walkA = walks[a]; topA = top[a]; }
      const dx = x[b] - ax, dz = z[b] - az;
      const far = Math.sqrt(dx * dx + dz * dz) + 1e-6, free = far - radiusA - radius[b];
      close[closeCount] = pair;
      closeCount += isLess(free, NEARLY_TOUCHING);
      const spaceB = space[b];
      // Two that neither walk nor mind can be close to each other.
      if (walkA + walks[b] === 0 && spaceA + spaceB === 0) continue;
      const nx = dx / far, nz = dz / far;
      if (free < Math.max(spaceA, spaceB) + (Math.max(topA, top[b]) * 2) / BRAKE) {
        near[nearCount] = pair;
        nearX[nearCount] = nx;
        nearZ[nearCount] = nz;
        nearFree[nearCount++] = free;
      }
      if (free < spaceA) press(a, nx, nz, 1 - free / spaceA);
      if (free < spaceB) press(b, -nx, -nz, 1 - free / spaceB);
      if (free > SIDESTEP_FROM) continue;
      if (walks[a] === 1 && left[a] > far) avoid(a, b, nx, nz, free);
      if (walks[b] === 1 && left[b] > far) avoid(b, a, -nx, -nz, free);
    }
  };

  /** What everybody would do if nobody were in the way. */
  const want = (end: number, dt: number) => {
    const settle = Math.min(1, 4 * dt);
    for (let i = 0; i < end; i++) {
      const press = Math.sqrt(pressX[i] * pressX[i] + pressZ[i] * pressZ[i]);
      if (walks[i] === 1) {
        // Someone to the left and someone to the right cancel out: then there is no way around, only waiting.
        detour[i] += (Math.max(-1, Math.min(1, blocked[i])) - detour[i]) * settle;
        const angle = detour[i] * DETOUR, straight = Math.abs(angle) < 0.01, cos = straight ? 1 : Math.cos(angle), sin = straight ? 0 : Math.sin(angle);
        const pace = Math.min(top[i] * rush[i], left[i] * BRAKE);
        wantedX[i] = (headX[i] * cos - headZ[i] * sin) * pace + pressX[i] * SHUFFLE;
        wantedZ[i] = (headX[i] * sin + headZ[i] * cos) * pace + pressZ[i] * SHUFFLE;
        yields[i] = 0;
        continue;
      }
      yields[i] = press > (yields[i] === 1 ? CONTENT : CROWDED) ? 1 : 0;
      const pace = yields[i] === 1 ? SHUFFLE / Math.max(press, 1e-6) : 0;
      wantedX[i] = pressX[i] * pace;
      wantedZ[i] = pressZ[i] * pace;
    }
  };

  /** Takes away the part of unit a's plan that would bring it too close to unit b. */
  const holdBack = (a: number, b: number, nx: number, nz: number, free: number) => {
    if (rush[a] > 1) return;
    const towards = wantedX[a] * nx + wantedZ[a] * nz;
    if (towards <= 0) return;
    // Where the other really goes, not what it wants: that could still change, and then the order of the pairs would matter.
    const flees = velocityX[b] * nx + velocityZ[b] * nz;
    const room = Math.max(0, free - space[a]) * BRAKE;
    const most = flees > 0 ? flees + room : room / 2;
    if (towards <= most) return;
    wantedX[a] -= nx * (towards - most);
    wantedZ[a] -= nz * (towards - most);
  };

  const queue = () => {
    const { first, second } = neighbours;
    for (let k = 0; k < nearCount; k++) {
      const a = first[near[k]], b = second[near[k]], nx = nearX[k], nz = nearZ[k], free = nearFree[k];
      holdBack(a, b, nx, nz, free);
      holdBack(b, a, -nx, -nz, free);
    }
  };

  /** Carries a shoved unit along, slower and slower. */
  const fly = (unit: number, dt: number) => {
    x[unit] += shoveX[unit] * dt;
    z[unit] += shoveZ[unit] * dt;
    const stays = 1 - SHOVE_FADES * dt;
    shoveX[unit] *= stays;
    shoveZ[unit] *= stays;
    if (Math.abs(shoveX[unit]) + Math.abs(shoveZ[unit]) > SHOVE_OVER) return;
    shoveX[unit] = shoveZ[unit] = shoved[unit] = 0;
  };

  const move = (end: number, dt: number) => {
    const most = ACCELERATION * dt;
    for (let i = 0; i < end; i++) {
      if (alive[i] !== 1) continue;
      const pace = Math.sqrt(wantedX[i] * wantedX[i] + wantedZ[i] * wantedZ[i]);
      const moved = moves[i];
      pause[i] -= dt;
      moves[i] = pause[i] <= 0 && pace > (moved === 1 ? STOPS_BELOW : STARTS_ABOVE) ? 1 : 0;
      if (moved === 1 && moves[i] === 0 && walks[i] === 1) pause[i] = HESITATES * (0.5 + 0.5 * chance(i, 0, HESITATION));
      let changeX = wantedX[i] * moves[i] - velocityX[i], changeZ = wantedZ[i] * moves[i] - velocityZ[i];
      const change = Math.sqrt(changeX * changeX + changeZ * changeZ);
      if (change > most) { changeX *= most / change; changeZ *= most / change; }
      velocityX[i] += changeX;
      velocityZ[i] += changeZ;
      x[i] += velocityX[i] * dt;
      z[i] += velocityZ[i] * dt;
      if (shoved[i] === 1) fly(i, dt);
      gives[i] = rush[i] > 1 ? BARGES : moves[i] === 1 ? 1 : STANDS_FIRM;
    }
  };

  /** Moves pairs apart that stand inside each other. */
  const separate = () => {
    const { first, second } = neighbours;
    for (let round = 0; round < ROUNDS; round++) for (let k = 0; k < closeCount; k++) {
      const a = first[close[k]], b = second[close[k]];
      const room = radius[a] + radius[b];
      let dx = x[b] - x[a], dz = z[b] - z[a];
      const square = dx * dx + dz * dz;
      if (square >= room * room) continue;
      let far = Math.sqrt(square);
      // On exactly the same spot every direction is as good, so take one from the unit number.
      if (far < 1e-6) { const angle = chance(a, b, DIRECTION) * 2 * Math.PI; dx = Math.cos(angle); dz = Math.sin(angle); far = 1; }
      const push = (room - (square < 1e-12 ? 0 : far)) / far;
      const shareA = (push * gives[a]) / (gives[a] + gives[b]), shareB = push - shareA;
      x[a] -= dx * shareA;
      z[a] -= dz * shareA;
      x[b] += dx * shareB;
      z[b] += dz * shareB;
    }
  };

  /** Measures how far everyone really came, and turns them a little. */
  const turn = (end: number, dt: number) => {
    const blend = Math.min(1, 10 * dt), ease = Math.min(1, EASE * dt);
    const cos = Math.cos(TURN * dt), sin = Math.sin(TURN * dt), smallTurn = Math.cos((TURN * dt) / ease);
    for (let i = 0; i < end; i++) {
      if (alive[i] !== 1) continue;
      const cameX = (x[i] - olderX[i]) / dt, cameZ = (z[i] - olderZ[i]) / dt;
      speed[i] += (Math.sqrt(cameX * cameX + cameZ * cameZ) - speed[i]) * blend;
      const fx = facingX[i], fz = facingZ[i];
      ahead[i] += (cameX * fx + cameZ * fz - ahead[i]) * blend;
      if (looks[i] === 0 && walks[i] === 0) continue;
      // Mostly to its goal, and more to where it walks the faster it goes.
      const toX = looks[i] === 1 ? lookX[i] - x[i] : headX[i] * 0.5 * top[i] + velocityX[i];
      const toZ = looks[i] === 1 ? lookZ[i] - z[i] : headZ[i] * 0.5 * top[i] + velocityZ[i];
      if (toX * toX + toZ * toZ < 1e-4) continue;
      const far = Math.sqrt(toX * toX + toZ * toZ), tx = toX / far, tz = toZ / far;
      const side = fx * tz - fz * tx < 0 ? -sin : sin;
      // A small turn slows down towards the end. A big one goes as fast as it can.
      const small = fx * tx + fz * tz > smallTurn;
      const newX = small ? fx + (tx - fx) * ease : fx * cos - fz * side, newZ = small ? fz + (tz - fz) * ease : fx * side + fz * cos;
      const length = Math.sqrt(newX * newX + newZ * newZ);
      facingX[i] = newX / length;
      facingZ[i] = newZ / length;
    }
  };

  return {
    view: { x, z, facingX, facingZ, speed, ahead },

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
      widest = Math.max(widest, command.radius);
      fastest = Math.max(fastest, command.speed);
      velocityX[unit] = velocityZ[unit] = speed[unit] = ahead[unit] = detour[unit] = space[unit] = pause[unit] = shoveX[unit] = shoveZ[unit] = 0;
      walks[unit] = looks[unit] = moves[unit] = yields[unit] = shoved[unit] = 0;
      solid[unit] = rush[unit] = 1;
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

    keepSpace({ unit, space: metres }) {
      check(unit);
      space[unit] = metres;
      roomiest = Math.max(roomiest, metres);
    },

    shove({ unit, byX, byZ }) {
      check(unit);
      shoveX[unit] += byX * SHOVE_FADES;
      shoveZ[unit] += byZ * SHOVE_FADES;
      shoved[unit] = 1;
    },

    rush({ unit, pace }) {
      check(unit);
      rush[unit] = pace;
      // Nobody hesitates at the start of a charge.
      pause[unit] = 0;
    },

    makeRoom(unit) {
      check(unit);
      solid[unit] = 0;
    },

    step(dt) {
      const { end } = units;
      findGoals(end);
      const pairs = neighbours.find(x, z, alive, solid, end, widest * 2 + Math.max(SIDESTEP_FROM, roomiest + fastest / BRAKE));
      lookAround(pairs);
      want(end, dt);
      queue();
      move(end, dt);
      separate();
      turn(end, dt);
    },
  };
}
