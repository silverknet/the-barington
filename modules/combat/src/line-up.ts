const NOBODY = -1;
/** Every ally already after an enemy makes it look this much further away. */
const CROWDED = 0.7;
/** Another enemy must look this much closer before a fighter changes its mind. */
const CHANGES_MIND = 0.7;
const TEAMS = 256;
/** In an even line, the ends are this many times the average spread away from the middle. */
const EDGE = 1.7;

/** Everybody who can fight, packed together so that looking through them is fast. */
interface LineUp {
  list(end: number, x: ArrayLike<number>, z: ArrayLike<number>, teams: Uint8Array, fights: (unit: number) => boolean): void;
  /** The best enemy for a unit: near, and not with too many after it already. -1 if there is none. */
  choose(unit: number, current: number, team: number, x: ArrayLike<number>, z: ArrayLike<number>, aimedAt: Int16Array, fights: (unit: number) => boolean): number;
  /**
   * How far a unit stands to the side of its own army, seen in the direction towards the enemy.
   * 0 is the middle, and 1 and -1 are about the edges.
   */
  outwards(unit: number, team: number, x: ArrayLike<number>, z: ArrayLike<number>, towardsX: number, towardsZ: number): number;
}

export function createLineUp(capacity: number): LineUp {
  const units = new Int32Array(capacity), unitX = new Float32Array(capacity), unitZ = new Float32Array(capacity), unitTeam = new Uint8Array(capacity);
  const members = new Int32Array(TEAMS), sumX = new Float64Array(TEAMS), sumZ = new Float64Array(TEAMS), squares = new Float64Array(TEAMS);
  let count = 0;

  return {
    list(end, x, z, teams, fights) {
      count = 0;
      members.fill(0);
      sumX.fill(0);
      sumZ.fill(0);
      squares.fill(0);
      for (let i = 0; i < end; i++) {
        if (!fights(i)) continue;
        const team = teams[i];
        units[count] = i;
        unitX[count] = x[i];
        unitZ[count] = z[i];
        unitTeam[count++] = team;
        members[team]++;
        sumX[team] += x[i];
        sumZ[team] += z[i];
        squares[team] += x[i] * x[i] + z[i] * z[i];
      }
    },

    choose(unit, current, team, x, z, aimedAt, fights) {
      const ax = x[unit], az = z[unit];
      let best = NOBODY, least = Infinity;
      if (current !== NOBODY) {
        const dx = x[current] - ax, dz = z[current] - az;
        best = current;
        least = (dx * dx + dz * dz) * (1 + CROWDED * (aimedAt[current] - 1)) * CHANGES_MIND;
      }
      for (let k = 0; k < count; k++) {
        const dx = unitX[k] - ax, dz = unitZ[k] - az;
        const square = dx * dx + dz * dz;
        if (square >= least || unitTeam[k] === team) continue;
        const i = units[k];
        if (i === current || !fights(i)) continue;
        const score = square * (1 + CROWDED * aimedAt[i]);
        if (score < least) { least = score; best = i; }
      }
      return best;
    },

    outwards(unit, team, x, z, towardsX, towardsZ) {
      const count = members[team];
      if (count < 2) return 0;
      const middleX = sumX[team] / count, middleZ = sumZ[team] / count;
      const spread = Math.sqrt(Math.max(0, squares[team] / count - middleX * middleX - middleZ * middleZ)) + 1e-6;
      return (towardsX * (z[unit] - middleZ) - towardsZ * (x[unit] - middleX)) / (spread * EDGE);
    },
  };
}
