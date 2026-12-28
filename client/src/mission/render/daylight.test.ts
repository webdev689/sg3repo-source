import assert from 'node:assert/strict';
import { test } from 'node:test';
import { provinces } from '../operations/provinces.ts';
import { castConcrete, woven, moulded } from '../operations/siteKit.ts';
import { daylight, raumLight } from './daylight.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { box, FINISH, FLOATS, rgb, WORKED } from './geometry.ts';
import { CAM, frameOf, recordingDevice, screen } from './rendererForTests.ts';
import { renderer } from './renderer.ts';

test('each landed world has distinct, representable sun and fill colours', () => {
  assert.deepEqual(Object.keys(daylight).sort(), provinces.map((p) => p.id).sort());
  assert.equal(new Set(Object.values(daylight).map((pair) => pair.join('/'))).size, provinces.length);
  for (const [sun, sky] of [...Object.values(daylight), raumLight]) {
    for (const tint of [sun, sky]) {
      assert.equal(Math.fround(tint), tint);
      assert.ok(Number.isInteger(tint) && tint > 0 && tint <= 0xffffff);
    }
    for (const shift of [0, 8, 16]) {
      const fill = (sky >>> shift) & 255;
      assert.ok(fill >= 86 && fill < ((sun >>> shift) & 255));
    }
  }
});

test('two moon seeds and the palette travel in the existing single frame write', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const moons = [
    { direction: [1, 0, 0] as const, radius: 0.08, seed: 0x12347777 },
    { direction: [0, 1, 0] as const, radius: 0.05, seed: 0xcccc3333 },
  ];
  const air = { haze: 0, zenith: 0, water: 0, front: 0.2, visibility: 720 };
  for (const [i, province] of provinces.entries()) {
    const light = daylight[province.id]!;
    const frame = frameOf(gpu)!;
    g.begin({ ...CAM, atmosphere: { ...air, moons, daylight: light } }, true);
    g.end();
    assert.equal(FRAME_FLOATS, 120);
    assert.deepEqual([...frame.data.slice(AT.seedA, AT.seedA + 3)], [0x7777, 0x1234, light[0]]);
    assert.deepEqual([...frame.data.slice(AT.seedB, AT.seedB + 3)], [0x3333, 0xcccc, light[1]]);
    assert.equal(gpu.writes.filter(([b]) => b === frame).length, i + 1);
  }
  g.begin({ ...CAM, atmosphere: { ...air, moons: [] } }, true);
  g.end();
  const frame = frameOf(gpu)!;
  for (const [index, start] of [AT.seedA, AT.seedB].entries())
    assert.deepEqual([...frame.data.slice(start, start + 3)], [0, 0, raumLight[index]]);
});

test('poured concrete keeps the same mesh, painted RGB, and vertex stride as plate steel', () => {
  const pour: number[] = [],
    plate: number[] = [];
  const colour = 0x86887a;
  for (const [out, paint] of [
    [pour, castConcrete(colour)],
    [plate, colour],
  ] as const)
    box(out, 0, 0, -1, 3, 4, 1, paint, 0.33);
  assert.deepEqual(rgb(castConcrete(colour)), rgb(colour));
  assert.equal(pour.length, 36 * FLOATS);
  assert.equal(plate.length, pour.length);
  for (let i = 0; i < pour.length; i += FLOATS) {
    assert.deepEqual(pour.slice(i, i + 6), plate.slice(i, i + 6));
    assert.equal(pour[i + 6], FINISH.concrete);
    assert.ok(plate[i + 6]! >= WORKED.from);
  }
});

test('the satchel weave and moulded shells leave size coordinates available to every metal edge', () => {
  const smallest: number[] = [];
  box(smallest, 0, 0, 0, 0.001, 0.001, 0.001, 0x111111);
  for (const [wrap, finish] of [
    [woven, FINISH.cloth],
    [moulded, FINISH.polymer],
  ] as const) {
    const out: number[] = [];
    box(out, 0, 0, 0, 0.6, 0.2, 0.4, wrap('#123456'));
    assert.equal(out.length, smallest.length);
    assert.deepEqual(rgb(wrap('#123456')), rgb(0x123456));
    for (let i = 6; i < out.length; i += FLOATS) {
      assert.equal(out[i], finish);
      assert.ok(smallest[i]! > finish + 0.5);
    }
  }
});
