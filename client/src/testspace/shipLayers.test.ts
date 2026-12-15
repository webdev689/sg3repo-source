import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Craft } from '../rules/flight.ts';
import { shipLayers } from './shipLayers.ts';

const FRAMES: Readonly<Record<string, number>> = {
  hull: 1,
  gear: 7,
  door_left: 3,
  door_right: 3,
  thrust_low: 3,
  thrust_high: 3,
  jet_nose_left: 4,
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
  overheated: false,
  aim: null,
  aimTicks: 0,
  lock: null,
  gunWait: 0,
  nextGun: 'left',
  rack: 4,
  thrust: 'none',
  jets: [],
  beam: 0,
  speed: 0,
};
const QUIET = {
  seconds: 0,
  jetSeconds: new Map<string, number>(),
  jetsOut: new Map<string, number>(),
  fired: { left: Infinity, right: Infinity },
};

test('parked, the ship shows its hull, its gear down and its doors shut, and nothing burns', () => {
  assert.deepEqual(shipLayers(PARKED, QUIET, frames), [
    ['hull', 0],
    ['gear', 6],
    ['door_left', 0],
    ['door_right', 0],
  ]);
});

test('flying, its gear and doors show their shares, its plume and lens flicker, its jets burst', () => {
  const craft: Craft = { ...PARKED, gear: 0.5, doors: 1, thrust: 'high', beam: 120, jets: ['nose_left'] };
  const showing = { ...QUIET, seconds: 1 / 12, jetSeconds: new Map([['nose_left', 0.01]]) };
  const shown = new Map(shipLayers(craft, showing, frames));
  assert.equal(shown.get('gear'), 3);
  assert.equal(shown.get('door_right'), 2);
  assert.equal(shown.get('thrust_high'), 1);
  assert.equal(shown.has('thrust_low'), false);
  assert.equal(shown.get('phaser'), 1);
  assert.equal(shown.get('jet_nose_left'), 0);
});

test('a jet flares up, flickers through its other frames while it fires, and dies off as it stops', () => {
  const firing: Craft = { ...PARKED, jets: ['nose_left'] };
  const shownAt = (seconds: number, jetSeconds: number) =>
    new Map(shipLayers(firing, { ...QUIET, seconds, jetSeconds: new Map([['nose_left', jetSeconds]]) }, frames));
  assert.equal(shownAt(0, 0).get('jet_nose_left'), 0);
  const flicker = [0, 1, 2, 3].map((frame) => shownAt(0.2 + frame / 12, 0.2).get('jet_nose_left'));
  assert.deepEqual(new Set(flicker), new Set([1, 2, 3]));
  const stopped = (since: number) =>
    new Map(shipLayers(PARKED, { ...QUIET, seconds: 1, jetsOut: new Map([['nose_left', since]]) }, frames));
  assert.equal(stopped(0).get('jet_nose_left'), 0);
  assert.equal(stopped(0.1).has('jet_nose_left'), false);
  const afar = { ...QUIET, seconds: 1 / 12 };
  assert.equal(new Map(shipLayers(firing, afar, frames)).get('jet_nose_left'), 2, "another's jet shows burning");
});

test("a gun's flash shows its two frames just after it fires, and then nothing", () => {
  const shown = (since: number) =>
    new Map(shipLayers(PARKED, { ...QUIET, fired: { left: since, right: Infinity } }, frames));
  assert.equal(shown(0).get('muzzle_left'), 0);
  assert.equal(shown(0.04).get('muzzle_left'), 1);
  assert.equal(shown(0.1).has('muzzle_left'), false);
  assert.equal(shown(0).has('muzzle_right'), false);
});
