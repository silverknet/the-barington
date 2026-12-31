const NOBODY = -1;
/** Every ally already after an enemy makes it look this much further away. */
const CROWDED = 0.7;
/** Another enemy must look this much closer before a fighter changes its mind. */
const CHANGES_MIND = 0.7;
const TEAMS = 256;
/** In an even line, the ends are this many times the average spread away from the middle. */
const EDGE = 1.7;
/** Metres across a square of the grid, and squares along each side. The grid wraps around, so the field can be any size. */
const CELL = 4;
const SIDE = 64;
const MASK = SIDE - 1;
/** Whoever is more than this many squares away is found by looking through everybody. */
const RINGS = 10;

type Places = ArrayLike<number>;

/** Everybody who can fight, sorted into squares of the field so that looking for someone near is fast. */
interface LineUp {
  list(end: number, x: Places, z: Places, teams: Uint8Array, fights: (unit: number) => boolean): void;
  /** The best enemy for a unit: near, and not with too many after it already. -1 if there is none. */
  choose(unit: number, current: number, team: number, x: Places, z: Places, aimedAt: Int16Array, fights: (unit: number) => boolean): number;
  /** The nearest enemy closer than `within` metres that can still be knocked over. -1 if there is none. */
  nearest(unit: number, team: number, x: Places, z: Places, within: number, stands: (unit: number) => boolean): number;
  /**
   * How far a unit stands to the side of its own army, seen in the direction towards the enemy.
   * 0 is the middle, and 1 and -1 are about the edges.
   */
  outwards(unit: number, team: number, x: Places, z: Places, towardsX: number, towardsZ: number): number;
}

const columnOf = (metres: number) => Math.floor(metres / CELL);
const cellAt = (column: number, row: number) => (column & MASK) + (row & MASK) * SIDE;
/** Teams that share a bit only cost a little time. */
const bitOf = (team: number) => 1 << (team & 31);

export function createLineUp(capacity: number): LineUp {
  const listed = new Int32Array(capacity), listedX = new Float32Array(capacity), listedZ = new Float32Array(capacity), listedTeam = new Uint8Array(capacity);
  /** Square c holds the units in `listed` from begin[c + 1] up to begin[c + 2], and somebody of each team in the bits of present[c]. */
  const begin = new Int32Array(SIDE * SIDE + 2), present = new Int32Array(SIDE * SIDE), cell = new Int32Array(capacity);
  const members = new Int32Array(TEAMS), sumX = new Float64Array(TEAMS), sumZ = new Float64Array(TEAMS), squares = new Float64Array(TEAMS);
  let count = 0;
  /** The best enemy so far, and how far away it looks. The searches share these, so that they need not hand out anything new. */
  let best = NOBODY, least = Infinity;

  const compare = (from: number, to: number, current: number, team: number, ax: number, az: number, aimedAt: Int16Array, fights: (unit: number) => boolean) => {
    for (let k = from; k < to; k++) {
      const dx = listedX[k] - ax, dz = listedZ[k] - az;
      const square = dx * dx + dz * dz;
      if (square >= least || listedTeam[k] === team) continue;
      const other = listed[k];
      if (other === current || !fights(other)) continue;
      const score = square * (1 + CROWDED * aimedAt[other]);
      if (score < least) { least = score; best = other; }
    }
  };

  return {
    list(end, x, z, teams, fights) {
      count = 0;
      for (const list of [members, sumX, sumZ, squares, begin, present]) list.fill(0);
      for (let i = 0; i < end; i++) {
        cell[i] = NOBODY;
        if (!fights(i)) continue;
        const team = teams[i], here = cellAt(columnOf(x[i]), columnOf(z[i]));
        cell[i] = here;
        begin[here + 1]++;
        present[here] |= bitOf(team);
        count++;
        members[team]++;
        sumX[team] += x[i];
        sumZ[team] += z[i];
        squares[team] += x[i] * x[i] + z[i] * z[i];
      }
      for (let c = 0; c <= SIDE * SIDE; c++) begin[c + 1] += begin[c];
      // Filling a square from its end moves its number from the end of the square to the beginning.
      for (let i = 0; i < end; i++) {
        if (cell[i] === NOBODY) continue;
        const k = --begin[cell[i] + 1];
        listed[k] = i;
        listedX[k] = x[i];
        listedZ[k] = z[i];
        listedTeam[k] = teams[i];
      }
    },

    choose(unit, current, team, x, z, aimedAt, fights) {
      const ax = x[unit], az = z[unit], own = bitOf(team);
      best = NOBODY;
      least = Infinity;
      if (current !== NOBODY) {
        const dx = x[current] - ax, dz = z[current] - az;
        best = current;
        least = (dx * dx + dz * dz) * (1 + CROWDED * (aimedAt[current] - 1)) * CHANGES_MIND;
      }
      const column = columnOf(ax), row = columnOf(az);
      for (let ring = 0; ring <= RINGS; ring++) {
        // Everybody in this ring and further out is at least this far away.
        const near = Math.max(0, ring - 1) * CELL;
        if (near * near >= least) return best;
        for (let down = -ring; down <= ring; down++) for (let across = -ring; across <= ring; across += Math.abs(down) === ring ? 1 : 2 * ring || 1) {
          const there = cellAt(column + across, row + down);
          if ((present[there] & ~own) !== 0) compare(begin[there + 1], begin[there + 2], current, team, ax, az, aimedAt, fights);
        }
      }
      compare(0, count, current, team, ax, az, aimedAt, fights);
      return best;
    },

    nearest(unit, team, x, z, within, stands) {
      const ax = x[unit], az = z[unit], own = bitOf(team);
      let found = NOBODY, shortest = within * within;
      for (let row = columnOf(az - within); row <= columnOf(az + within); row++) for (let column = columnOf(ax - within); column <= columnOf(ax + within); column++) {
        const there = cellAt(column, row);
        if ((present[there] & ~own) === 0) continue;
        for (let k = begin[there + 1]; k < begin[there + 2]; k++) {
          const dx = listedX[k] - ax, dz = listedZ[k] - az, square = dx * dx + dz * dz;
          if (square >= shortest || listedTeam[k] === team || !stands(listed[k])) continue;
          shortest = square;
          found = listed[k];
        }
      }
      return found;
    },

    outwards(unit, team, x, z, towardsX, towardsZ) {
      const size = members[team];
      if (size < 2) return 0;
      const middleX = sumX[team] / size, middleZ = sumZ[team] / size;
      const spread = Math.sqrt(Math.max(0, squares[team] / size - middleX * middleX - middleZ * middleZ)) + 1e-6;
      return (towardsX * (z[unit] - middleZ) - towardsZ * (x[unit] - middleX)) / (spread * EDGE);
    },
  };
}
