import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Particle } from '../mission/run.ts';
import { burst, seeded } from '../mission/scene/burst.ts';
import type { MissionEvent } from '../rules/mission.ts';
import { sparked } from './sparks.ts';

const BURST: MissionEvent = {
  kind: 'burst',
  x: 1,
  y: 0.4,
  z: -20,
  color: '#b43827',
  count: 3,
  speed: 4.4,
  born: 12.5,
  seed: 1847,
};

/** A spark born at `born` that lives `life` seconds. */
const spark = (born: number, life: number) => ({ born, life }) as Particle;

test("a burst makes its sparks from its seed, as the rules' own burst would", () => {
  const made: Particle[] = [];
  burst(made, 12.5, seeded(1847), 1, 0.4, -20, '#b43827', 3, 4.4);
  assert.deepEqual(sparked([], { t: 12.5, step: 'boss' }, { t: 12.5 + 1 / 60 }, [BURST]), made);
});

test('a tick of a step played by hand burns out the spent sparks before it makes any; a still or a filmed tick keeps them', () => {
  const sparks = [spark(1, 0.5), spark(12, 0.9)];
  assert.deepEqual(sparked(sparks, { t: 12.5, step: 'boss' }, { t: 12.6 }, []), [spark(12, 0.9)]);
  assert.deepEqual(sparked(sparks, { t: 12.5, step: 'boss' }, { t: 12.5 }, []), sparks, 'paused, the clock stood');
  assert.deepEqual(sparked(sparks, { t: 12.5, step: 'awaken' }, { t: 12.6 }, []), sparks, 'a film');
});

test('every spark goes as the rules clear them, and a burst after it is kept', () => {
  const after = sparked([spark(12, 0.9)], { t: 12.5, step: 'vault' }, { t: 12.6 }, [{ kind: 'clear' }, BURST]);
  assert.equal(after.length, 3);
  assert.deepEqual(sparked([spark(12, 0.9)], null, { t: 0 }, [BURST, { kind: 'clear' }]), []);
});
