import { chance } from '@barington/chance';

/** What makes one fighter different from the next. By unit number, from 0 to 1 unless it says otherwise. */
interface Characters {
  /** Bold ones wait closer to the enemy, join a fight that is already crowded, and go around the side sooner. */
  readonly bold: Float32Array;
  /** Metres from the enemy at which it waits for its turn, on top of its reach. */
  readonly distance: Float32Array;
  /** Metres of free space it likes while it waits. */
  readonly space: Float32Array;
  /** How many may already fight an enemy when it joins. */
  readonly joins: Uint8Array;
  /** Rests this many times as long as others between swings. */
  readonly calm: Float32Array;
  draw(unit: number): void;
}

const BOLD = 1;
const DISTANCE = 2;
const SPACE = 3;
const CALM = 4;

export function createCharacters(capacity: number): Characters {
  const bold = new Float32Array(capacity), distance = new Float32Array(capacity), space = new Float32Array(capacity), calm = new Float32Array(capacity);
  const joins = new Uint8Array(capacity);
  return {
    bold, distance, space, joins, calm,
    draw(unit) {
      const brave = chance(unit, 0, BOLD);
      bold[unit] = brave;
      distance[unit] = 0.8 + (1 - brave) * 1.4 + chance(unit, 0, DISTANCE) * 0.8;
      space[unit] = 0.5 + chance(unit, 0, SPACE) * 0.7;
      joins[unit] = brave > 0.85 ? 3 : brave > 0.35 ? 2 : 1;
      calm[unit] = 0.6 + chance(unit, 0, CALM) * 0.9;
    },
  };
}
