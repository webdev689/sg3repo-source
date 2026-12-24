import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barrels, sills } from './barrels.ts';
import { cel } from './muzzleFlash.ts';
import { aimedPort, aperture, lower } from './sightFlash.ts';
import { firing, firearmPort } from './firearmMotion.ts';
import type { Firearm } from './firearmAtlas.ts';

const patch = () => new Uint8ClampedArray(96 * 80 * 4);
const pos = (x: number, y: number) => ((y - 24) * 96 + x - 48) * 4;
const get = (p: Uint8ClampedArray, x: number, y: number) => [...p.subarray(pos(x, y), pos(x, y) + 4)];
const hot = [255, 251, 234, 255];
const dot = [255, 70, 25, 255];

test('the first two native Longwatch flashes turn down the bore behind the post, and the hip cel keeps its own', () => {
  const idle = patch(),
    hip = patch();
  hip.set(hot, pos(108, 65));
  hip.set(hot, pos(105, 65));
  hip.set([120, 130, 140, 255], pos(104, 65));
  idle.set(dot, pos(96, 58));
  const aimed = idle.slice();
  aperture(aimed, hip, 0);
  assert.deepEqual(get(aimed, 96, 58), dot);
  assert.deepEqual(get(aimed, 94, 57), hot);
  assert.deepEqual(get(hip, 108, 65), hot);
  let lit = 0;
  for (let i = 3; i < aimed.length; i += 4) if (aimed[i]) lit++;
  assert.equal(lit, 2, 'the metal beside the flash stays at the hip');
});

test('Longwatch lifts the post and bore together on the original shot clock, with a fixed 2.25× lens', () => {
  const ms = [20, 20, 20, 30, 30, 40, 60, 80, 100, 120];
  const clip = { ms, total: 520, cells: [] };
  const view: Firearm = {
    icon: '',
    zoom: 1,
    start: 0,
    held: [0, 0, 0],
    rest: clip,
    aim: clip,
    fire: { ...clip, frames: [] },
    reload: clip,
  };
  const stroke = [
    [96, 57],
    [97, 55],
    [97, 54],
    [97, 55],
    [96, 56],
    [96, 57],
    [96, 57],
  ];
  // Its optics hide the barrel, so a shot comes up from under the glass, which kicks with the post but for the scope's.
  const under = (sight: number, [x, y]: readonly number[]) =>
    sight === 3 ? [96, 104] : [x, sight ? y! - 58 + sills.Longwatch![sight - 1]! : y];
  for (const [variant, interval] of [
    [4, 1],
    [5, 0.625],
  ] as const) {
    for (const sight of [0, 1, 2, 3]) {
      const kit = {
        foundry: 'Dorset' as const,
        weapon: 'Longwatch',
        variant,
        sight,
        interval,
        reload: 2,
        commit: 1,
        rounds: 3,
        loadedRounds: 4,
        mag: 4,
        reserve: 4,
        damage: 10,
        heat: 0,
        pressure: 1,
        rpm: 60 / interval,
        range: 1,
        capacity: 4,
      };
      let time = 0;
      for (const [tick, duration] of ms.entries()) {
        const state = { gun: 'Dorset', action: 'fire', armory: { ...kit, shot: time / 1000 }, aim: 1 };
        const aimed = firing(state, view);
        assert.equal(aimed.tick, tick);
        assert.deepEqual(firearmPort(aimed, view), under(sight, stroke[tick] ?? [96, 58]));
        if (tick === 2) assert.deepEqual(firearmPort(firing({ ...state, aim: 0 }, view), view), [110, 59]);
        time += duration;
      }
      const seated = firing({ gun: 'Dorset', action: 'idle', armory: { ...kit, shot: time / 1000 }, aim: 1 }, view);
      assert.equal(seated.moving, false);
      assert.deepEqual(firearmPort(seated, view), under(sight, [96, 58]));
    }
  }
});

test('a raised sight and its moving post register the actual tracer in normal and reduced motion', () => {
  const c = { ms: [20, 20, 20, 20], total: 80, cells: [] };
  const v: Firearm = {
    icon: '',
    zoom: 2,
    start: 20,
    held: [0, 0, 0],
    rest: c,
    aim: c,
    fire: { ...c, frames: [] },
    reload: c,
  };
  const armory = {
    foundry: 'Jovian' as const,
    weapon: 'Oracle',
    variant: 4,
    sight: 2,
    shot: 0.021,
    interval: 1,
    reload: 1,
    commit: 1,
    rounds: 1,
    loadedRounds: 1,
    mag: 1,
    reserve: 0,
    damage: 1,
    heat: 0,
    pressure: 1,
    rpm: 60,
    range: 1,
    capacity: 1,
  };
  for (const steady of [true, false]) {
    const state = { gun: 'Jovian', armory, action: 'fire', aim: 1, steady };
    const shot = firing(state, v);
    assert.equal(shot.tick, 2);
    assert.deepEqual(firearmPort(shot, v), [97, 56]);
    assert.deepEqual(firearmPort(firing({ ...state, armory: { ...armory, sight: 0 } }, v), v), [97, 52]);
    assert.deepEqual(firearmPort(firing({ ...state, action: 'idle', armory: { ...armory, shot: 2 } }, v), v), [96, 60]);
  }
  assert.deepEqual(aimedPort('Solstice', 3, 2, 59), [96, 59]);
  assert.deepEqual(aimedPort('Solstice', 1, 2, 59), [97, 66]);
  assert.deepEqual(aimedPort('Thresher', 0, 3, 59), [95, 56]);
});

test('an optic that hides the barrel shows no shot on its reticle, only what rises from under the glass', () => {
  for (const [weapon, rows] of Object.entries(sills)) {
    const [, , bore] = barrels[weapon]!;
    assert.deepEqual(aimedPort(weapon, 0, -1, bore), [96, bore], `${weapon}'s open sights look along the barrel`);
    for (const [i, row] of rows.entries()) {
      assert.deepEqual(aimedPort(weapon, i + 1, -1, bore), [96, row], weapon);
      assert.ok(row - 54 >= 10, `${weapon}'s flash burns clear of the line of sight`);
    }
  }
});

test('smoke in an optic’s glass rises from lower down, behind the frame, and leaves the dot and the gun', () => {
  const at = (x: number, y: number) => (y * cel.width + x) * 4;
  const read = (p: Uint8ClampedArray, x: number, y: number) => [...p.subarray(at(x, y), at(x, y) + 4)];
  const rest = new Uint8ClampedArray(cel.width * cel.height * 4);
  const smoke = [0xaf, 0xae, 0xad, 255];
  rest.set(dot, at(96, 54));
  for (let x = 80; x < 112; x++) rest.set([9, 9, 18, 255], at(x, 64));
  const aim = rest.slice();
  aim.set(smoke, at(94, 52));
  aim.set(smoke, at(97, 54));
  aim.set(smoke, at(20, 64));
  lower(aim, rest, [0, 0], 10);
  assert.deepEqual(read(aim, 94, 52), [0, 0, 0, 0]);
  assert.deepEqual(read(aim, 94, 62), smoke);
  assert.deepEqual(read(aim, 97, 54), [0, 0, 0, 0]);
  assert.deepEqual(read(aim, 97, 64), [9, 9, 18, 255]);
  assert.deepEqual(read(aim, 96, 54), dot);
});
