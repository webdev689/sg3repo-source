import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora } from '../field/kit.ts';
import type { Picture } from '../render/g.ts';
import type { Cut } from './fieldDamage.ts';
import { forestFloor } from './forestFloor.ts';
import type { Operation } from './layout.ts';
import { provinces } from './provinces.ts';

function plot(
  grade: number,
  options: { road?: number; entry?: boolean; used?: boolean; cuts?: Cut[]; far?: boolean } = {},
) {
  const n = 33 * 33;
  const op = {
    height: (x: number) => 10 + x * grade,
    roadDistance: () => options.road ?? 22,
    heights: new Float32Array(n),
    province: provinces[0],
    sites: [],
    detail: { grain: new Uint8Array(n).fill(202), lift: new Int8Array(n) },
    seed: 72,
  } as unknown as Operation;
  const paint = {
    wear: new Uint8Array(n).fill(Number(!!options.used)),
    mask: new Uint8Array(n),
    cleared: () => !!options.entry,
  };
  const calls: { wood: number; rock: number; young: number; forks: number } = { wood: 0, rock: 0, young: 0, forks: 0 };
  const floor = forestFloor(
    op,
    paint,
    {
      tri(a, b, c, colour, settle) {
        assert.ok([...a, ...b, ...c].every(Number.isFinite));
        assert.ok(colour !== undefined);
        if (settle) calls.rock++;
        else calls.wood++;
      },
      sprite(_image, x, y, z, w, h) {
        assert.ok(h < 3.4 && w > 0 && y <= op.height(x, z));
        calls.young++;
      },
      rod() {
        calls.forks++;
      },
    },
    options.cuts,
    0,
    0,
    32,
    !!options.far,
  )!;
  return { calls, floor };
}

test('young stands and windfall use the same tree species, with roots and logs retained across detail levels', () => {
  const saved = flora[0];
  flora[0] = {} as Picture;
  try {
    function draw(age: number, far = false) {
      const { floor, calls } = plot(0.1, { far });
      for (let i = 0; i < 72; i++) floor.stand(i, 0, 0, 8, 0, age);
      return calls;
    }
    const old = draw(0.87);
    assert.ok(old.wood > 0 && old.forks > 0 && !old.young);
    assert.deepEqual(draw(0.87, true), old);
    const young = draw(0.12);
    assert.ok(young.young > 0 && !young.wood);
    assert.equal(draw(0.12, true).young, 0);
  } finally {
    if (saved) flora[0] = saved;
    else flora.length = 0;
  }
});

test('downhill fans need a pitched slope, and all new growth respects occupied ground', () => {
  const flat = plot(0.05),
    bank = plot(0.64);
  for (let i = 0; i < 64; i++) for (const sample of [flat, bank]) sample.floor.talus(i, 0, 0, 0.9);
  assert.ok(bank.calls.rock > 0 && !flat.calls.rock);
  for (const options of [
    { road: 9 },
    { entry: true },
    { used: true },
    { cuts: [{ x: 0, z: 0, radius: 12, depth: 1 }] },
  ]) {
    const { floor, calls } = plot(0.54, options);
    for (let i = 0; i < 64; i++) {
      floor.stand(i, 0, 0, 9, 0, 0.95);
      floor.talus(i, 0, 0, 0.92);
    }
    assert.deepEqual(calls, { young: 0, wood: 0, forks: 0, rock: 0 });
  }
});
