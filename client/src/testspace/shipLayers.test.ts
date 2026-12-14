import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Craft } from '../rules/flight.ts';
import { shipLayers } from './shipLayers.ts';

const FRAMES: Readonly<Record<string, number>> = {
  hull: 1,
  gear_nose: 5,
  gear_left: 5,
  gear_right: 5,
  door_left: 3,
  door_right: 3,
  thrust_low: 3,
  thrust_high: 3,
  jet_nose_left: 2,
  muzzle_left: 2,
  muzzle_right: 2,
  phaser: 2,
};
const frames = (layer: string) => FRAMES[layer] ?? 0;
const PARKED: Craft = {
  place: [0, 0, 0],
  velocity: [0, 0, 0],
  turn: [1, 0, 0, 0],
  rates: [0, 0, 0],
  gear: 1,
  doors: 0,
  heat: 0,
  locked: false,
  gunWait: 0,
  nextGun: 'left',
  rack: 4,
  thrust: 'none',
  jets: [],
  beam: 0,
  speed: 0,
};
const QUIET = { seconds: 0, jetSeconds: new Map<string, number>(), fired: { left: Infinity, right: Infinity } };

test('parked, the ship shows its hull, its legs down and its doors shut, and nothing burns', () => {
  assert.deepEqual(shipLayers(PARKED, QUIET, frames), [
    ['hull', 0],
    ['gear_nose', 4],
    ['gear_left', 4],
    ['gear_right', 4],
    ['door_left', 0],
    ['door_right', 0],
  ]);
});

test('flying, its legs and doors show their shares, its plume and lens flicker, its jets puff then fill', () => {
  const craft: Craft = { ...PARKED, gear: 0.5, doors: 1, thrust: 'high', beam: 120, jets: ['nose_left'] };
  const showing = { ...QUIET, seconds: 1 / 18, jetSeconds: new Map([['nose_left', 0.01]]) };
  const shown = new Map(shipLayers(craft, showing, frames));
  assert.equal(shown.get('gear_left'), 2);
  assert.equal(shown.get('door_right'), 2);
  assert.equal(shown.get('thrust_high'), 1);
  assert.equal(shown.has('thrust_low'), false);
  assert.equal(shown.get('phaser'), 1);
  assert.equal(shown.get('jet_nose_left'), 0);
  const later = new Map(shipLayers(craft, { ...showing, jetSeconds: new Map([['nose_left', 0.2]]) }, frames));
  assert.equal(later.get('jet_nose_left'), 1);
});

test("a gun's flash shows its two frames just after it fires, and then nothing", () => {
  const shown = (since: number) =>
    new Map(shipLayers(PARKED, { ...QUIET, fired: { left: since, right: Infinity } }, frames));
  assert.equal(shown(0).get('muzzle_left'), 0);
  assert.equal(shown(0.04).get('muzzle_left'), 1);
  assert.equal(shown(0.1).has('muzzle_left'), false);
  assert.equal(shown(0).has('muzzle_right'), false);
});
