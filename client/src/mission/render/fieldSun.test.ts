import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daylight, raumLight } from './daylight.ts';
import { fieldSun, skyTint } from './fieldSun.ts';
import { frameOf, recordingDevice, screen, CAM } from './rendererForTests.ts';
import { renderer } from './renderer.ts';
import { AT } from './frameUniform.ts';
import { lightWindow } from './fieldShadows.ts';

test('the local clock brings the catalog sun across the sky without changing world identity', () => {
  const eye = { x: 0, y: 110, z: 0, yaw: 0, pitch: 0 };
  for (const id of Object.keys(daylight)) {
    const am = fieldSun(id, 6)!;
    assert.ok(Math.abs(am.direction[1]) < 1e-6);
    assert.equal(am, fieldSun(id, 6.01));
    const pm = fieldSun(id, 18)!;
    assert.ok(am.direction[0] > 0 && pm.direction[0] < 0);
    assert.ok(lightWindow({ ...eye, solar: am })[0] < lightWindow({ ...eye, solar: pm })[0]);
    assert.ok(pm.moons.every((m) => m.direction[1] > -Math.sin(m.radius)));
    const noon = fieldSun(id, 12)!;
    assert.deepEqual(noon.gains, daylight[id]);
    const night = fieldSun(id, 24)!;
    assert.equal(night, fieldSun(id, 0));
    assert.ok(night.direction[1] < 0 && night.gains[0] < noon.gains[0]);
    assert.ok(skyTint([1, 1, 1], night, true)[2] < skyTint([1, 1, 1], noon, true)[2]);
  }
  assert.equal(fieldSun('unknown', 12), undefined);
  assert.equal(fieldSun('briar', NaN), undefined);
});

test('changing the sun rebuilds just the light map, and a frame without a clock restores the original field', async () => {
  const gpu = recordingDevice();
  const g = await renderer(gpu.device, () => screen, undefined, true);
  const atmosphere = {
    haze: 0xb49388,
    zenith: 0x718392,
    water: 0x438392,
    visibility: 1000,
    front: 0.3,
    moons: [],
    sunKey: 'briar-1',
    terrainKey: 'briar',
  };
  const paint = (hour?: number) => {
    const before = gpu.passes.length;
    const solar = hour === undefined ? undefined : fieldSun('briar', hour);
    g.begin({ ...CAM, atmosphere, ...(solar && { solar }) }, true);
    g.end();
    const data = frameOf(gpu)!.data;
    assert.equal(data[AT.slope], Math.fround(solar?.slope ?? 0));
    assert.equal(data[AT.seedA + 2], solar?.gains[0] ?? raumLight[0]);
    assert.equal(data[AT.seedB + 2], solar?.gains[1] ?? raumLight[1]);
    if (solar) assert.deepEqual(Array.from(data.slice(AT.star, AT.star + 3)), solar.direction.map(Math.fround));
    return gpu.passes.length - before;
  };
  assert.equal(paint(8), 2);
  assert.equal(paint(8.01), 1);
  assert.equal(paint(17), 2);
  assert.equal(paint(), 2);
  assert.equal(paint(), 1);
});
