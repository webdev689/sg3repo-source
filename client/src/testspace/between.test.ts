import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Craft } from '../rules/flight.ts';
import { craftAhead, flown } from './between.ts';
import { rotate } from './chase.ts';

const CRAFT: Craft = {
  place: [10, 20, 30],
  velocity: [0, 60, -6],
  turn: [1, 0, 0, 0],
  rates: [0, 0, 1.2],
  gear: 0,
  doors: 0,
  heat: 0,
  overheated: false,
  aim: null,
  aimTicks: 0,
  lock: null,
  gunWait: 0,
  nextGun: 'left',
  rack: 4,
  thrust: 'low',
  jets: [],
  beam: 0,
  speed: 60,
};

test('a thing flies on along its velocity, and stays as it was at no time on', () => {
  assert.deepEqual(flown({ place: [1, 2, 3], velocity: [10, 0, -20], lock: 4 }, 0.5), {
    place: [6, 2, -7],
    velocity: [10, 0, -20],
    lock: 4,
  });
  assert.deepEqual(craftAhead(CRAFT, 0).place, CRAFT.place);
});

test('the craft moves on and turns on as its rates turn it: a yaw to the right takes its nose east', () => {
  const ahead = craftAhead(CRAFT, 0.25);
  assert.deepEqual(ahead.place, [10, 35, 28.5]);
  const nose = rotate(ahead.turn, [0, 1, 0]);
  assert.ok(Math.abs(Math.atan2(nose[0], nose[1]) - 0.3) < 1e-9, `the nose is ${nose.join(', ')}`);
  assert.equal(ahead.gear, CRAFT.gear);
});
