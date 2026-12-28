import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airOf, geologyFrame } from '../operations/biosphere.ts';
import { range } from '../operations/geology.ts';
import { noise } from '../operations/land.ts';
import { provinces } from '../operations/provinces.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { billboard, FLOATS, ground } from './geometry.ts';
import { CAM, frameOf, recordingDevice, screen } from './rendererForTests.ts';
import { renderer } from './renderer.ts';

test('all landed profiles preserve their real bed direction and survive the blast bit', () => {
  const keys = provinces.map((p) => p.id);
  assert.deepEqual(Object.keys(airOf).sort(), keys.sort());
  assert.equal(new Set(Object.values(airOf).map((a) => a.join('/'))).size, keys.length);
  const rocks = new Set<number>();
  for (const p of provinces) {
    const bed = range(p, 7314, noise(7314)).bedding;
    const [tag, gx, gz] = geologyFrame(p.id, bed)!;
    const bits = -tag;
    assert.ok(bits > 1 && bits < 0x800000);
    assert.equal(Math.fround(tag - 0x800000), tag - 0x800000);
    assert.ok(Math.abs((bits & 255) / 16 - bed.spacing) <= 1 / 32 + 0.00001);
    assert.ok(Math.abs(((bits >>> 8) & 63) / 63 - bed.moisture) < 0.008);
    assert.ok(Math.abs(gx * bed.x + gz * bed.z) < 1e-7);
    assert.ok(Math.abs(Math.hypot(gx, gz) - bed.dip) < 1e-7);
    const [density, wind] = airOf[p.id]!;
    assert.ok(Math.abs(0.7 + ((bits >>> 17) & 7) * 0.1 - density) <= 0.050001);
    assert.ok(Math.abs(0.7 + ((bits >>> 20) & 7) * 0.1 - wind) <= 0.050001);
    rocks.add((bits >>> 14) & 7);
  }
  assert.equal(rocks.size, 7);
  assert.equal(geologyFrame('briar'), undefined);
});

test('a blast ends on the next frame, with no field data leaking into a vault, training or the ship', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const data = frameOf(gpu)!.data;
  const strata = geologyFrame(provinces[0].id, range(provinces[0], 8, noise(8)).bedding)!;
  const atmosphere = { haze: 0, zenith: 0, water: 0, front: 0.2, visibility: 720, moons: [], strata };
  for (const blast of [false, true, false]) {
    g.begin({ ...CAM, atmosphere }, true);
    if (blast) g.light(CAM.x, CAM.y, CAM.z, 0xffb571, 1, 10, 'blast');
    g.end();
    assert.equal(data[AT.vault], strata[0] - (blast ? 0x800000 : 0));
    assert.equal(FRAME_FLOATS, 120);
  }
  g.begin({ ...CAM, vault: [0.5, 0.25, 1] }, false);
  g.end();
  assert.deepEqual([...data.slice(AT.vault, AT.vault + 3)], [0.5, 0.25, 1]);
  for (const drill of [true, false]) {
    g.begin({ ...CAM, drill }, false);
    g.end();
    assert.equal(data[AT.vault], -1);
    assert.equal(data[AT.climate], Number(drill));
  }
});

test('each corner keeps both the signed grade and local drainage at the original stride', () => {
  for (const puddle of [0, 0.004, 0.5, 0.82, 1]) {
    const corners: number[] = [];
    const bed = (slope: number) => ({ sun: 0.76, light: [1, 1, 1] as const, slope, puddle });
    ground(corners, [0, 0, 0], [0, 1, 1], [1, 2, 0], bed(-1), bed(0.04), bed(1));
    assert.equal(corners.length, 3 * FLOATS);
    for (const [i, slope] of [-1, 0.04, 1].entries()) {
      const code = Math.fround(corners[i * FLOATS + 7]!);
      const level = Math.floor((code + 1.5) * 0.25);
      assert.ok(Math.abs(code - 4 * level - slope) < 0.00004);
      assert.ok(Math.abs(level / 255 - puddle) < 0.002);
    }
  }
});

test('emission does not shift either edge of a grounded billboard', () => {
  for (const heat of [0, 1, 65, 255]) {
    const out: number[] = [];
    billboard(out, [0, 0, -3], [1, 1.2, 1], CAM, 0, -heat);
    for (let i = 6; i < out.length; i += FLOATS) {
      const slot = Math.floor(out[i]! * 0.5);
      assert.ok(-slot === heat);
      assert.ok([0, 1].includes(out[i]! - slot * 2));
    }
  }
});
