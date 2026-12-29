import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HeavyGun } from '../../rules/ordnance.ts';
import type { Gun } from '../run.ts';
import type { Pulse } from './kick.ts';
import { ignition } from './pose.ts';
import { arrivalOf, impactLight, impactSparks, lookOf, spreadOf } from './shotProjection.ts';

const shot = (kind: Gun, distance = 40) =>
  ({ kind, distance, seed: 7, beam: kind === 'Saturnian' }) as unknown as Pulse;
const look = (foundry: Exclude<Gun, HeavyGun>, weapon: string, variant: number) =>
  lookOf(foundry, { foundry, weapon, variant });

test('a shot burns the colour of its own flash, and its class sets its weight', () => {
  assert.equal(look('Jovian', 'Horizon', 0).color, look('Jovian', 'Warden', 6).color);
  assert.equal(look('Jovian', 'Oracle', 4).color, look('Jovian', 'Undertow', 8).color);
  assert.notEqual(look('Jovian', 'Oracle', 4).color, look('Jovian', 'Horizon', 0).color);
  const [rifle, lmg, sniper] = [
    look('Dorset', 'Sentry', 0),
    look('Dorset', 'Barrage', 2),
    look('Dorset', 'Longwatch', 4),
  ];
  assert.ok(rifle.punch < lmg.punch && lmg.punch < sniper.punch);
  assert.deepEqual(look('Crimson', 'Claret', 0), lookOf('Crimson'), 'a gun not yet known is its maker\u2019s rifle');
});

test('the pellet shotguns show each pellet and Sickle shows both its barrels', () => {
  const pellets = spreadOf(shot('Dorset', 10), look('Dorset', 'Breacher', 7));
  assert.equal(new Set(pellets.map(String)).size, 8);
  for (const [right, up] of pellets) assert.ok(Math.hypot(right, up) < 0.55);
  assert.deepEqual(spreadOf(shot('Dorset', 10), look('Dorset', 'Breacher', 6)), [[0, 0]]);
  assert.equal(look('Saturnian', 'Sickle', 6).barrels.length, 2);
  assert.equal(look('Saturnian', 'Solstice', 4).barrels.length, 1);
});

test('the range and field share the impact envelope and the eight points of a shell', () => {
  const shell = look('Dorset', 'Breacher', 7);
  const plate = { ...shot('Dorset', 4), impact: true, organic: false };
  const hit = impactLight(plate, shell, 0, false)!;
  assert.deepEqual(hit.pellets, spreadOf(plate, shell));
  assert.equal(hit.pellets?.length, 8);
  assert.equal(hit.strength, 0.92);
  assert.equal(hit.color, shell.color);
  assert.equal(impactLight(plate, shell, 0.06, true)!.strength, 0.12);
  const flesh = impactLight({ ...plate, organic: true }, shell, 0, false)!;
  assert.equal(flesh.pellets, undefined);
  assert.equal(flesh.color, '#fa5851');
  assert.equal(impactLight(plate, shell, -0.01, false), undefined);
  assert.equal(impactLight(plate, shell, 0.12, false), undefined);
  assert.equal(impactLight({ ...plate, impact: false }, shell, 0, false), undefined);
});

test('a beam lands at once, and a round after the time it takes to fly there', () => {
  assert.equal(arrivalOf(shot('Saturnian')), 0);
  assert.equal(arrivalOf(shot('Crimson')), (40 - 0.55) / 1500);
  assert.equal(arrivalOf(shot('Dorset')), (40 - 0.55) / 350);
});

test('impact sparks fly out and are gone within a third of a second', () => {
  const sparks = (age: number) => {
    const fragments: unknown[] = [];
    impactSparks(shot('Crimson'), lookOf('Crimson'), age, (...rod) => fragments.push(rod));
    return fragments;
  };
  assert.equal(sparks(-0.1).length, 0);
  assert.equal(sparks(0.1).length, 10);
  assert.notDeepEqual(sparks(0.1), sparks(0.2));
  assert.equal(sparks(0.3).length, 0);
});

test('a flash is lit on the gun as it stood at ignition, whatever the gun has done since', () => {
  const now = { gun: 'Crimson', action: 'reload', age: 0.4, aim: 1, armory: { weapon: 'Claret', shot: 0.4 } };
  const then = ignition(now as unknown as Parameters<typeof ignition>[0]);
  assert.deepEqual(then, { ...now, action: 'fire', age: 0, armory: { weapon: 'Claret', shot: 0 } });
  assert.equal(now.armory.shot, 0.4);
});
