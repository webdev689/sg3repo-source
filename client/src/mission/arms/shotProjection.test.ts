import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Gun } from '../run.ts';
import type { Pulse } from './kick.ts';
import { ignition } from './pose.ts';
import { arrivalOf, cuts, exposure, impactSparks, lookOf, motes, pathAt, spreadOf } from './shotProjection.ts';

const shot = (kind: Gun, distance = 40) =>
  ({ kind, distance, seed: 7, beam: kind === 'Saturnian' }) as unknown as Pulse;
const look = (foundry: Exclude<Gun, 'Gatling'>, weapon: string, variant: number) =>
  lookOf(foundry, { foundry, weapon, variant });
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual}, ${expected}`);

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
  assert.ok(rifle.width < lmg.width && lmg.width < sniper.width);
  assert.ok(sniper.hangs && !rifle.hangs);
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

test('a round flies with its trail behind it, while a beam is whole at once and lets go of the barrel', () => {
  const [beam, bolt] = [shot('Saturnian'), shot('Crimson')];
  assert.equal(arrivalOf(beam), 0);
  const arrival = arrivalOf(bolt);
  assert.equal(arrival, (40 - 0.55) / 1500);
  assert.equal(arrivalOf(shot('Dorset')), (40 - 0.55) / 350);
  const rifle = lookOf('Crimson');
  assert.ok(exposure(bolt, rifle, 0, arrival).head < 1);
  assert.deepEqual(exposure(bolt, rifle, arrival + rifle.linger, arrival), { head: 1, tail: 1, level: 0, root: 0 });
  const early = exposure(beam, lookOf('Saturnian'), 0, 0),
    late = exposure(beam, lookOf('Saturnian'), 0.045, 0);
  assert.deepEqual(early, { head: 1, tail: 0, level: 1, root: 1 });
  assert.ok(late.level > 0 && late.level < 1 && late.root === 0 && late.tail === 0);
});

test('the path is measured as the screen shows it, from the muzzle to the hit', () => {
  near(pathAt(40, 0), 0);
  near(pathAt(40, 1), 1);
  assert.ok(pathAt(40, 0.5) < 0.05, 'half way across the screen is close to the gun');
  assert.equal(pathAt(0.4, 0.3), 0.3, 'and a hit nearer than the muzzle has no path to squeeze');
});

test('the lit path is cut into pieces of one depth ratio, from its tail to its head', () => {
  const pieces = cuts(14, 0.2, 0.9, 8);
  assert.equal(pieces.length, 9);
  assert.ok(Math.abs(pieces[0]![0] - 0.2) < 1e-9 && Math.abs(pieces[8]![0] - 0.9) < 1e-9);
  const depths = pieces.map(([, along]) => 0.55 + along * (14 - 0.55));
  for (let i = 1; i < 8; i++)
    assert.ok(Math.abs(depths[i + 1]! / depths[i]! - depths[i]! / depths[i - 1]!) < 1e-9, `piece ${i}`);
});

test('only a fluid and a beam shed light along the path, once the shot has landed', () => {
  const kinds: Gun[] = ['Crimson', 'Jovian', 'Saturnian', 'Dorset'];
  const shed = (kind: Gun, age: number) => motes(shot(kind), lookOf(kind), age, 0);
  assert.deepEqual(
    kinds.map((kind) => shed(kind, 0.05).length > 0),
    [false, true, true, false],
  );
  assert.ok(shed('Jovian', 0.1)[0]![1] > shed('Jovian', 0.05)[0]![1], 'the drops fall');
  for (const kind of kinds) assert.equal(shed(kind, -0.01).length + shed(kind, 0.3).length, 0);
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

test('a shot leaves the gun as it stood at ignition, whatever the gun has done since', () => {
  const now = { gun: 'Crimson', action: 'reload', age: 0.4, aim: 1, armory: { weapon: 'Claret', shot: 0.4 } };
  const then = ignition(now as unknown as Parameters<typeof ignition>[0]);
  assert.deepEqual(then, { ...now, action: 'fire', age: 0, armory: { weapon: 'Claret', shot: 0 } });
  assert.equal(now.armory.shot, 0.4);
});
