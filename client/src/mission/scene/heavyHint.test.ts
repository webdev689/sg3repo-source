import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { heavyHint } from './heavyHint.ts';

const lobber = (t: number, left: number, more: object = {}) =>
  ({ t, gun: 'Lobber', action: 'idle', ammo: { Lobber: left }, heavy: { spares: 2 }, ...more }) as unknown as Run;

test('a first drum tells its three tips, each once and for a few seconds', () => {
  assert.equal(heavyHint(lobber(10, 6), 'keys'), 'Left mouse   Lob a grenade');
  assert.equal(heavyHint(lobber(13.9, 6), 'keys'), 'Left mouse   Lob a grenade');
  assert.equal(heavyHint(lobber(14.1, 6), 'keys'), undefined);
  assert.equal(heavyHint(lobber(15, 5), 'keys'), undefined);
  assert.equal(heavyHint(lobber(16, 4), 'pad'), 'Hold LT   Ladder sight');
  assert.equal(heavyHint(lobber(18, 2), 'keys'), 'B   Grenades bounce first');
  assert.equal(heavyHint(lobber(18, 2), 'keys', { keyPreset: 'close' }), 'V   Grenades bounce first');
  assert.equal(heavyHint(lobber(18, 2), 'keys', { keyPreset: 'classic' }), 'V   Grenades bounce first');
  assert.equal(heavyHint(lobber(18, 2), 'touch'), 'FUSE   Grenades bounce first');
  assert.equal(heavyHint(lobber(40, 6), 'keys'), undefined, 'not again with the next drum');
  assert.equal(heavyHint(lobber(3, 6), 'keys'), 'Left mouse   Lob a grenade', 'a new mission');
});

test('the pack’s tip waits until there is something to fill, and the Gatling has none of its own', () => {
  const heavy = { spares: 2, pack: 4 };
  assert.equal(heavyHint(lobber(1, 5, { heavy }), 'keys'), undefined);
  assert.equal(heavyHint(lobber(1, 0, { heavy }), 'touch'), undefined, 'reload from the full belt');
  assert.equal(heavyHint(lobber(1, 0, { heavy: { spares: 4, belt: 4, pack: 6 } }), 'pad'), undefined);
  assert.equal(heavyHint(lobber(2, 5, { heavy: { spares: 1, pack: 4 } }), 'keys'), 'T   Refill from the pack');
  const gatling = { gun: 'Gatling', ammo: { Gatling: 200 }, heavy };
  assert.equal(heavyHint(lobber(3, 0, gatling), 'keys'), undefined);
});

test('a refill uses a tap where the same button can open squad orders', () => {
  const team = { squad: { me: 0, mates: [{ slot: 1 }] }, heavy: { spares: 1, pack: 4 } };
  assert.match(heavyHint(lobber(0, 4, team), 'keys')!, /^Tap T   Refill/);
  assert.match(heavyHint(lobber(0, 4, team), 'pad')!, /^Tap D-pad ↓   Refill/);
  assert.match(heavyHint(lobber(0, 4, team), 'touch')!, /^FILL   Refill/);
  assert.equal(heavyHint(lobber(1, 4, { ...team, action: 'fire' }), 'keys'), undefined);
});
