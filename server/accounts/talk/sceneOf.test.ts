import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REGIONS } from '../../../shared/war/galaxy.ts';
import { begin } from '../../../shared/war/war.ts';
import { HOUR_NOW } from '../../../shared/war/warForTests.ts';
import type { MissionView } from '../commandMission.ts';
import { NOW_HERE, war, warScene } from './factsForTests.ts';
import { placeOf, sceneOf } from './sceneOf.ts';

test('every planet is there, with how many regions each side has', () => {
  assert.equal(Object.keys(warScene.regions).length, REGIONS.length);
  const counted = warScene.planets.flatMap(({ held }) => Object.values(held)).reduce((sum, n) => sum + n, 0);
  assert.equal(counted, Object.values(warScene.regions).filter((side) => side !== 'nobody').length);
});

test('the fight nearest its end comes first, with the hours it has', () => {
  const [first] = warScene.fronts;
  assert.deepEqual(first, {
    ...{ planet: 'Castor', region: 'Signal Hill', attacker: 'Lattice', defender: 'Dorset', bar: 0.91, left: 30 },
  });
  const back = warScene.fronts.find(({ region }) => region === 'Breakwater');
  assert.deepEqual([back?.attacker, back?.left], ['the factions', undefined]);
});

test("the news keeps the map's names and how long ago it was", () => {
  assert.deepEqual(warScene.news[0], {
    ...{ hours: 3, what: 'took', planet: 'Orra', region: 'Dusk Shelf', by: 'Lattice', from: 'Crimson' },
  });
  assert.equal(warScene.news[2]?.region, undefined);
});

test('a mission is told only once there are orders for one', () => {
  const view = (stage: string) =>
    ({ assignment: { stage, at: 'tern/south-cut', kind: 'conquest', level: 2 } }) as unknown as MissionView;
  assert.equal(warScene.mission, undefined);
  assert.equal(sceneOf(war, view('refused'), NOW_HERE).mission, undefined);
  assert.deepEqual(sceneOf(war, view('selected'), NOW_HERE).mission, {
    ...{ planet: 'Tern', region: 'South Cut', kind: 'Conquest', level: 'Hard', begun: false },
  });
  assert.equal(sceneOf(war, view('active'), NOW_HERE).mission?.begun, true);
});

test('the Axis is there only while it is', () => {
  const plain = { ...begin(HOUR_NOW), axis: null };
  assert.equal(sceneOf(plain, undefined, NOW_HERE).axis, undefined);
  const here = { ...plain, axis: { planet: 'ember', until: HOUR_NOW + 40, took: 1 } } as unknown as typeof war;
  assert.deepEqual(sceneOf(here, undefined, NOW_HERE).axis, { planet: 'Ember', left: 40, took: 1 });
});

test('a place reads as the map has it', () => {
  assert.deepEqual(placeOf('tern/cold-harbor'), { planet: 'Tern', region: 'Cold Harbor' });
  assert.deepEqual(placeOf('ember'), { planet: 'Ember' });
});
