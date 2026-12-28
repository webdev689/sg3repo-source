import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { serviceHatch } from './shiftHatch.ts';

test('the gate keeps its footprint, locks shut under guard and never turns a leaf inside out', () => {
  function sample(f: number, held = false) {
    const boxes: number[][] = [];
    let lights = 0;
    const g = {
      box(x: number, y: number, z: number, w: number, h: number, d: number) {
        assert.ok(Math.abs(x) + w / 2 <= 0.71 && Math.abs(z) + d / 2 <= 0.65);
        assert.ok(y - h / 2 >= 0 && w > 0 && h > 0 && d > 0);
        boxes.push([x, y, z, w, h, d]);
      },
      glow() {
        lights++;
      },
    };
    serviceHatch(g as unknown as G, 0, 0, 0, f, held);
    const aperture = boxes.filter((b) => b[1] === 0.052).reduce((sum, b) => sum + b[3]!, 0);
    return { aperture, lights, boxes };
  }
  const shut = sample(0),
    moving = sample(0.5),
    open = sample(1);
  assert.deepEqual(shut, sample(-1));
  assert.deepEqual(open, sample(1.1));
  assert.deepEqual(shut, sample(1, true));
  assert.ok(shut.aperture > moving.aperture && moving.aperture > open.aperture);
  assert.equal(open.lights, 2);
  assert.equal(shut.lights, 0);
});
