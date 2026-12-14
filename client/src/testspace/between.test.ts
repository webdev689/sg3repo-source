import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TICK_HZ } from '../../../generated/messages/ts/layout.ts';
import { type Craft, flightFrom, readCraft, start } from '../rules/flight.ts';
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

test('a tick ahead, the craft drawn turns as the flight turns it and stands about where it puts it', () => {
  const wasm = readFileSync(new URL('../../../generated/wasm/flight.wasm', import.meta.url));
  const flight = flightFrom(new WebAssembly.Module(wasm));
  const held = {
    ...{ forward: 1, strafe: 0, lift: 0, yaw: 0.6, pitch: 0.5, roll: -0.4 },
    ...{ boost: false, gear: false, blaster: false, missile: false, phaser: false },
  };
  let world = start();
  // Two seconds in, the gear is up and every turn's rate has reached the stick's.
  for (let tick = 0; tick < 120; tick++) world = flight.step(world, held);
  const [now, next] = [readCraft(world), readCraft(flight.step(world, held))];
  const ahead = craftAhead(now, 1 / TICK_HZ);
  ahead.turn.forEach((part, index) => assert.ok(Math.abs(part - (next.turn[index] ?? 0)) < 1e-9, `turn ${index}`));
  // The thrust's push over the tick is all that differs.
  assert.ok(Math.hypot(...ahead.place.map((part, index) => part - (next.place[index] ?? 0))) < 0.05);
});
