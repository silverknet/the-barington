/** Cells across and down. The grid wraps around, so the map can be any size. */
const SIDE = 128;
const MASK = SIDE - 1;
/** Room for this many pairs per unit. In the densest crowd there are about ten. */
const PAIRS_PER_UNIT = 24;

interface Neighbours {
  /** Lists every pair of units closer than `sight`, once. Returns how many there are. */
  find(x: Float64Array, z: Float64Array, alive: ArrayLike<number>, solid: Uint8Array, end: number, sight: number): number;
  readonly first: Int32Array;
  readonly second: Int32Array;
}

/** Sorts units into a grid, so each one only looks at the cells around it. */
export function createNeighbours(capacity: number): Neighbours {
  const cell = new Int32Array(capacity).fill(-1);
  /** Cell c holds the units in `sorted` from begin[c + 1] up to begin[c + 2]. */
  const begin = new Int32Array(SIDE * SIDE + 2);
  const sorted = new Int32Array(capacity);
  /** Places in the same order as `sorted`, so looking through a cell reads memory in a straight line. */
  const sortedX = new Float64Array(capacity), sortedZ = new Float64Array(capacity);
  const first = new Int32Array(capacity * PAIRS_PER_UNIT), second = new Int32Array(capacity * PAIRS_PER_UNIT);

  return {
    first,
    second,

    find(x, z, alive, solid, end, sight) {
      begin.fill(0);
      for (let i = 0; i < end; i++) {
        const here = alive[i] === 1 && solid[i] === 1 ? (Math.floor(x[i] / sight) & MASK) + (Math.floor(z[i] / sight) & MASK) * SIDE : -1;
        cell[i] = here;
        if (here >= 0) begin[here + 1]++;
      }
      for (let c = 0; c <= SIDE * SIDE; c++) begin[c + 1] += begin[c];
      // Filling a cell from its end moves its number from the end of the cell to the beginning.
      for (let i = 0; i < end; i++) {
        if (cell[i] < 0) continue;
        const k = --begin[cell[i] + 1];
        sorted[k] = i;
        sortedX[k] = x[i];
        sortedZ[k] = z[i];
      }

      const square = sight * sight;
      let count = 0;
      for (let a = 0; a < end; a++) {
        const here = cell[a];
        if (here < 0) continue;
        const column = here & MASK, row = here >> 7, ax = x[a], az = z[a];
        // Half of the cells around it. The other half finds this unit from its own side.
        for (let look = 0; look < 5; look++) {
          const there = look === 0 ? here : look === 1 ? ((column + 1) & MASK) + row * SIDE : ((column + look - 3) & MASK) + ((row + 1) & MASK) * SIDE;
          const last = begin[there + 2];
          for (let k = begin[there + 1]; k < last; k++) {
            const dx = sortedX[k] - ax, dz = sortedZ[k] - az;
            if (dx * dx + dz * dz >= square) continue;
            const b = sorted[k];
            if ((look === 0 && b <= a) || count >= first.length) continue;
            first[count] = a;
            second[count++] = b;
          }
        }
      }
      return count;
    },
  };
}
