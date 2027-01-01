import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three';
import { chance } from '@barington/chance';
import type { Particles, ParticlesDeps } from './contract.ts';
import { createLook } from './look.ts';

/** The slowest ones of a burst have this share of the speed of the quickest. */
const SLOWEST = 0.4;
/** One number per use of chance. */
const SIDEWAYS = 61;
const FORWARDS = 62;
const UP = 63;
const SPEED = 64;
const OWN = 65;

/**
 * Particles are written into a ring, once, and never touched again.
 * The graphics card works out where each one is from how it began and how long ago that was.
 */
export function createParticles({ effects, capacity }: ParticlesDeps): Particles {
  const names = Object.keys(effects), look = createLook(Object.values(effects), capacity);
  const geometry = new InstancedBufferGeometry();
  const start = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const flight = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('start', start);
  geometry.setAttribute('flight', flight);
  geometry.setAttribute('position', new BufferAttribute(Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = 0;
  const object = new Mesh(geometry, look.material);
  object.frustumCulled = false;
  object.receiveShadow = true;

  const starts = start.array, flights = flight.array;
  /** How many there have ever been, and how many of them the graphics card was told about. */
  let total = 0, sent = 0, now = 0;

  /** Hands a part of the ring to the graphics card. three.js clears the list once it has them. */
  const send = (from: number, count: number) => {
    for (const attribute of [start, flight]) {
      attribute.addUpdateRange(from * 4, count * 4);
      attribute.needsUpdate = true;
    }
  };

  return {
    object,

    burst({ effect, x, y, z, towardsX, towardsZ, count }) {
      const number = names.indexOf(effect), { speed, spread } = effects[effect];
      for (let i = 0; i < count; i++, total++) {
        const alongX = towardsX * (1 - spread) + (chance(total, 0, SIDEWAYS) * 2 - 1) * spread;
        const alongZ = towardsZ * (1 - spread) + (chance(total, 0, FORWARDS) * 2 - 1) * spread;
        // More fly up than down, because the ground is never far away.
        const alongY = (chance(total, 0, UP) * 1.6 - 0.5) * spread;
        const pace = (speed * (SLOWEST + chance(total, 0, SPEED) * (1 - SLOWEST))) / (Math.sqrt(alongX * alongX + alongY * alongY + alongZ * alongZ) + 1e-9);
        const at = (total % capacity) * 4;
        starts[at] = x;
        starts[at + 1] = y;
        starts[at + 2] = z;
        starts[at + 3] = now;
        flights[at] = alongX * pace;
        flights[at + 1] = alongY * pace;
        flights[at + 2] = alongZ * pace;
        // The number of the effect, and behind the point a number from 0 to 1 that is its own.
        flights[at + 3] = number + chance(total, 0, OWN) * 0.99;
      }
    },

    step(dt) {
      now += dt;
      look.time.value = now;
      if (sent === total) return;
      const count = Math.min(total - sent, capacity), from = (total - count) % capacity, before = Math.min(count, capacity - from);
      send(from, before);
      if (count > before) send(0, count - before);
      sent = total;
      look.newest.value = (total - 1) % capacity;
      geometry.instanceCount = Math.min(total, capacity);
    },

    dispose() {
      geometry.dispose();
      look.material.dispose();
    },
  };
}
