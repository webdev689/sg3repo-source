import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deposits } from '../operations/biosphere.ts';
import { provinces } from '../operations/provinces.ts';
import { castConcrete } from '../operations/siteKit.ts';
import { surfaceWeather } from '../operations/weather.ts';
import { AT } from './frameUniform.ts';
import { box, FINISH, FLOATS, WORKED } from './geometry.ts';
import { renderer } from './renderer.ts';
import { CAM, frameOf, recordingDevice, screen } from './rendererForTests.ts';

test('all planetary deposits and residual wetness reach the renderer and clear when leaving the field', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const data = frameOf(gpu)!.data;
  const here = surfaceWeather();
  const profiles = new Set<number>(),
    colours = new Set<number>();
  for (const province of provinces) {
    const op = { seed: 71, province };
    const d = deposits[province.id]!;
    here(op, CAM, 12, 1);
    const air = here(op, CAM, 23, 0);
    g.begin({ ...CAM, atmosphere: air }, true);
    g.end();
    const code = data[AT.patina]!;
    assert.equal(code, d.patina);
    for (const [i, value] of [d.salt, d.iron, d.facets, d.veil].entries()) {
      const channel = ((code >>> (6 * i)) & 63) / 63;
      assert.ok(Math.abs(value - channel) <= 0.008);
    }
    assert.equal(data[AT.residue], Math.fround(air.weather.residue));
    assert.equal(data[AT.residue]! > 0, air.weather.climate === 1);
    profiles.add(code);
    colours.add(d.grain);
  }
  assert.equal(profiles.size, provinces.length);
  assert.equal(colours.size, provinces.length);
  g.begin(CAM, false);
  g.end();
  assert.equal(data[AT.patina], 0);
  assert.equal(data[AT.residue], 0);
});

test('a cast slab carries its face lengths and corner order in the existing coordinate after float conversion', () => {
  for (const lengths of [
    [0.087, 2.13, 39],
    [211.8, 9.2, 11],
    [23.7, 0.12, 4.2],
  ] as const) {
    const [w, h, d] = lengths;
    const slab: number[] = [];
    box(slab, 0, 0, 0, w, h, d, castConcrete(0x404040), 1.23, -0.072, 0.023);
    assert.equal(slab.length, 36 * FLOATS);
    for (const [side, size] of [
      [w, h],
      [w, h],
      [w, d],
      [w, d],
      [d, h],
      [d, h],
    ].entries()) {
      for (const [v, corner] of [0, 1, 3, 3, 2, 0].entries()) {
        const i = (side * 6 + v) * FLOATS;
        const code = Math.fround(slab[i + 7]!);
        assert.equal(slab[i + 6], FINISH.concrete);
        assert.equal(code & 3, corner);
        for (const [axis, expected] of size.entries()) {
          const dimension = 0.01 * 2 ** (((code >>> (2 + axis * 11)) & 2047) / WORKED.steps);
          assert.ok(Math.abs(dimension - expected) / expected < 0.013);
        }
      }
    }
  }
});
