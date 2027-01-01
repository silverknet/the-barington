import type { Actions, HitsView } from '@barington/combat';
import type { CrowdView } from '@barington/crowd';
import type { Particles } from '@barington/particles';

/** Metres above the ground where blows land, and where a shield is held. */
const CHEST = 1.3;
const SHIELD = 1.1;
/** Metres from the middle of a knight to its armour, and to its shield. */
const ARMOUR = 0.3;
const ARM = 0.45;
/** Drops for every hit, and more of them for every point of health that it cost. */
const FEWEST = 3;
const PER_DAMAGE = 0.6;
const POOLS = 3;
const SPARKS = 10;
const FALL: Actions['fall'] = 3;

interface BloodDeps {
  readonly hits: HitsView;
  readonly action: ArrayLike<number>;
  readonly places: CrowdView;
  readonly burst: Particles['burst'];
}

/** Shows the hits of the latest step: blood, or sparks from a shield. */
export const createBlood = ({ hits, action, places, burst }: BloodDeps) => () => {
  const { count, victim, damage, blocked } = hits;
  for (let i = 0; i < count; i++) {
    const unit = victim[i], x = places.x[unit], z = places.z[unit], towardsX = hits.towardsX[i], towardsZ = hits.towardsZ[i];
    if (blocked[i] === 1) {
      burst({ effect: 'sparks', x: x - towardsX * ARM, y: SHIELD, z: z - towardsZ * ARM, towardsX: -towardsX, towardsZ: -towardsZ, count: SPARKS });
      continue;
    }
    // It splashes back at whoever struck. A blow that kills goes right through.
    const drops = Math.round(FEWEST + damage[i] * PER_DAMAGE);
    burst({ effect: 'blood', x: x - towardsX * ARMOUR, y: CHEST, z: z - towardsZ * ARMOUR, towardsX: -towardsX, towardsZ: -towardsZ, count: drops });
    if (action[unit] !== FALL) continue;
    burst({ effect: 'blood', x: x + towardsX * ARMOUR, y: CHEST, z: z + towardsZ * ARMOUR, towardsX, towardsZ, count: drops });
    burst({ effect: 'pool', x, y: CHEST, z, towardsX, towardsZ, count: POOLS });
  }
};
