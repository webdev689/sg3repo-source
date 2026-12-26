import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portraitMood } from './portraitMood.ts';

const fresh = { p: { hp: 100 }, dead: 0, hurt: 0, t: 12, repair: -5, aim: 0 };

test('a hit restarts the flinch, then the face settles into the current injury', () => {
  const wounded = { ...fresh, p: { hp: 31, tired: true }, aim: 1 };
  assert.deepEqual(
    [1, 0.65, 0.55, 1, 0.1, 0].map((hurt) => portraitMood({ ...wounded, hurt })),
    ['hit', 'hit', 'wince', 'hit', 'wince', 'wounded'],
  );
  assert.equal(portraitMood({ ...fresh, p: { hp: 0 }, hurt: 1 }), 'down');
  assert.equal(portraitMood({ ...fresh, dead: 0.2, hurt: 1 }), 'down');
});
test('injuries follow the trauma and critical HUD thresholds and override fatigue and aim', () => {
  assert.deepEqual(
    [25, 25.1, 34.9, 35].map((health) => portraitMood({ ...fresh, p: { hp: health, tired: true }, aim: 1 })),
    ['critical', 'wounded', 'wounded', 'winded'],
  );
  assert.equal(portraitMood({ ...fresh, aim: 1 }), 'focused');
  assert.equal(portraitMood(fresh), 'ready');
});
test('only a successful recent heal can produce relief', () => {
  const healed = { ...fresh, repair: 11.8, amount: 40 };
  assert.equal(portraitMood(healed), 'relief');
  assert.equal(portraitMood({ ...healed, hurt: 0.99 }), 'hit');
  assert.equal(portraitMood({ ...healed, amount: 0 }), 'ready');
  assert.equal(portraitMood({ ...healed, t: 11.7 }), 'ready');
  assert.equal(portraitMood({ ...healed, t: 12.5 }), 'ready');
  assert.equal(portraitMood({ ...healed, incoming: [{ born: 11.9, loss: 8, bearing: 0 }] }), 'ready');
});
