import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Camera } from '../render/g.ts';
import { fieldFinish, fouling, lensWater } from './fieldFinish.ts';

const camera: Camera = {
  x: 0,
  y: 1.61,
  z: 0,
  yaw: 0,
  pitch: 0,
  atmosphere: {
    haze: 0x888888,
    zenith: 0x77aaee,
    visibility: 300,
    water: 0x175966,
    moons: [],
    front: 0.8,
    weather: { climate: 1, fixed: true, residue: 0.88, wave: [0.5, 0.1, 0.4], lightning: 0.8, patina: 17 << 6 },
  },
};

test('wet receiver follows held front history and stops sky effects under cover', () => {
  const coat = fieldFinish(camera, 10, false)!;
  assert.equal(coat.wet, 0.88);
  assert.equal(coat.drift, 60);
  assert.equal(coat.iron, 17 / 63);
  const roof = fieldFinish({ ...camera, sheltered: true }, 10, false)!;
  assert.ok(roof.shade > 0);
  assert.equal(roof.wet, 0);
  assert.equal(roof.flash, 0);
  assert.equal(roof.grit, 0);
  assert.equal(fieldFinish(undefined, 10, false), undefined);
  const still = fieldFinish(camera, 50, true)!;
  assert.equal(still.drift, 0);
  assert.equal(still.flash, 0);
  const snow = structuredClone(camera);
  snow.atmosphere!.weather!.climate = 2;
  assert.equal(fieldFinish(snow, 10, false)!.frost, 0.8);
  assert.equal(fieldFinish(snow, 10, false)!.wet, 0);
});
test('weather cannot cross the central aiming window in full, balanced or reduced quality', () => {
  const centre = new Set<number>();
  const pen = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (let u = x; u < x + w; u++)
        for (let v = y; v < y + h; v++) if (Math.abs(u - 96) < 5 && Math.abs(v - 54) < 5) centre.add(192 * v + u);
    },
  };
  const g = pen as unknown as OffscreenCanvasRenderingContext2D;
  for (const visualTier of [0, 1, 2] as const)
    for (let i = 0; i < 120; i++) {
      const coat = fieldFinish({ ...camera, visualTier }, i / 6, false)!;
      for (const size of [6, 9, 17, 32]) lensWater(g, coat, 96, 54, size, size);
    }
  assert.equal(centre.size, 0);
  assert.equal(pen.globalAlpha, 1);
  fouling(g, fieldFinish(camera, 8, false)!, 60, 48, 72, 54);
  assert.equal(pen.globalCompositeOperation, 'source-over');
  assert.equal(pen.globalAlpha, 1);
});
