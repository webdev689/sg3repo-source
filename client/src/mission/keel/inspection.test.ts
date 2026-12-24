import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ShipPart } from '../../platform/vesselModules.ts';
import { Inspection } from './inspection.ts';

const parts: readonly ShipPart[] = ['ship', 'bays', 'drives', 'bridge'];
const upright = (hfov: number, aspect: number) =>
  (Math.atan(Math.tan((hfov * Math.PI) / 360) / aspect) * 360) / Math.PI;

test('whatever the window’s shape, the part looked at keeps its share of the picture each way', () => {
  for (const part of parts) {
    const { hfov: across } = new Inspection().camera(part, 0, 0.6, true);
    for (const aspect of [0.6, 1, 1.6, 3.4, 5]) {
      const { hfov } = new Inspection().camera(part, 0, aspect, true);
      assert.ok(hfov >= across - 1e-9 && upright(hfov, aspect) >= 20.9, `${part} at ${aspect}: ${hfov}`);
    }
  }
});

test('the camera eases to the next part and drifts round it; held steady it does neither', () => {
  const eased = new Inspection();
  const [ship, drives] = (['ship', 'drives'] as const).map((part) => new Inspection().camera(part, 0, 2, true));
  assert.deepEqual(eased.camera('ship', 0, 2, false).eye, ship!.eye);
  const between = eased.camera('drives', 0.1, 2, false).eye[0];
  assert.ok(between > ship!.eye[0] && between < drives!.eye[0]);
  const there = eased.camera('drives', 9, 2, false).eye;
  assert.ok(Math.abs(there[0] - drives!.eye[0]) < 1.2 && there[0] !== drives!.eye[0]);
  const steady = new Inspection();
  steady.camera('ship', 0, 2, true);
  assert.deepEqual(steady.camera('drives', 0.1, 2, true), drives);
  assert.deepEqual(steady.camera('drives', 7, 2, true), drives);
});
