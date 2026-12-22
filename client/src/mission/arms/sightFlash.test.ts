import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimedPort, registerFlash } from './sightFlash.ts';
import { firing, firearmPort } from './firearmMotion.ts';
import type { Firearm } from './firearmAtlas.ts';

const patch = () => new Uint8ClampedArray(96 * 80 * 4);
const pos = (x: number, y: number) => ((y - 24) * 96 + x - 48) * 4;
const get = (p: Uint8ClampedArray, x: number, y: number) => [...p.subarray(pos(x, y), pos(x, y) + 4)];
const empty = [0, 0, 0, 0];
const hot = [255, 251, 234, 255];
const dot = [255, 70, 25, 255];

test('only the long scope takes Longwatch rim reflections. The first two native flashes stay behind the post', () => {
  const idle = patch(),
    source = patch();
  source.set(hot, pos(108, 65));
  source.set(hot, pos(105, 65));
  const rim = [255, 229, 158, 255];
  for (const sight of [0, 1, 2, 3]) {
    const image = patch();
    image.set(rim, pos(52, 62));
    image.set(rim, pos(94, 100));
    image.set(dot, pos(96, 58));
    idle.set(dot, pos(96, 58));
    const original = image.slice();
    registerFlash('Longwatch', sight, 0, image, idle, source);
    if (sight === 3) assert.deepEqual(image, original);
    else {
      assert.deepEqual(get(image, 52, 62), empty);
      assert.deepEqual(get(image, 94, 100), empty);
      assert.deepEqual(get(image, 96, 58), dot);
      assert.deepEqual(get(image, 94, 57), hot);
      registerFlash('Longwatch', sight, 2, original, idle, source);
      assert.deepEqual(get(original, 94, 57), empty);
    }
  }
  assert.deepEqual(get(source, 108, 65), hot);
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
        assert.deepEqual(firearmPort(aimed, view), sight === 3 ? [96, 58] : (stroke[tick] ?? [96, 58]));
        if (tick === 2) assert.deepEqual(firearmPort(firing({ ...state, aim: 0 }, view), view), [110, 59]);
        time += duration;
      }
      const seated = firing({ gun: 'Dorset', action: 'idle', armory: { ...kit, shot: time / 1000 }, aim: 1 }, view);
      assert.equal(seated.moving, false);
      assert.deepEqual(firearmPort(seated, view), [96, 58]);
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
  assert.deepEqual(aimedPort('Solstice', 1, 2, 59), [97, 56]);
  assert.deepEqual(aimedPort('Thresher', 0, 3, 59), [95, 56]);
});

test('Jovian spray and the Breacher flash move once, with no copy left behind or spill across the reticle', () => {
  for (const [weapon, sight, tick, x, y] of [
    ['Oracle', 2, 1, 93, 49],
    ['Breacher', 0, 0, 89, 61],
  ] as const) {
    const image = patch(),
      idle = patch();
    image.set(hot, pos(x, y));
    image.set(hot, pos(x + 1, y));
    idle.set(dot, pos(97, weapon === 'Oracle' ? 60 : 59));
    image.set(dot, pos(97, 59));
    registerFlash(weapon, sight, tick, image, idle);
    assert.deepEqual(get(image, x, y), empty);
    assert.deepEqual(get(image, 96, 59), hot);
    assert.deepEqual(get(image, 97, 59), dot);
    assert.deepEqual(get(image, 99, 69), empty);
  }
});
