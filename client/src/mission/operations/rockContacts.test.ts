import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../render/g.ts';
import { worn } from './ecology.ts';
import { partsWithin } from './missionGround.ts';
import { outcrops } from './outcrops.ts';
import { firsts } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { rockContacts } from './rockContacts.ts';
import { hewn } from './rocks.ts';
import { shelterStone } from './shelters.ts';
import type { Stand } from './structures.ts';

function gap(stands: Stand[], x: number, y: number, z: number) {
  let nearest = Infinity;
  for (const part of stands) {
    if (Math.abs(part.y - y) > part.h / 2) continue;
    const dx = x - part.x,
      dz = z - part.z,
      c = Math.cos(part.yaw),
      s = Math.sin(part.yaw);
    const u = Math.abs(dx * c - dz * s) - part.w / 2,
      v = Math.abs(dx * s + dz * c) - part.d / 2;
    nearest = Math.min(nearest, Math.hypot(Math.max(0, u), Math.max(0, v)));
  }
  return nearest;
}

const bastion = firsts.find((world) => world.terrain === 'desert')!;

test('the open shoulder beside the Bastion spire clears a vehicle and the rock still stops it', () => {
  const region = generateRegion(bastion, 7314),
    at = { x: 293.1383, z: 574.7264 },
    parts = partsWithin(region, at, 40, (p) => Math.hypot(p.x - at.x, p.z - at.z) < 40);
  // The old 21.8 by 15.84 m box filled this shoulder. Its corner was over five metres beyond the stone.
  const y = region.height(at.x, at.z);
  for (const dy of [0.5, 1, 1.8, 2.8]) assert.ok(gap(parts, at.x, y + dy, at.z) > 2);
  const rocks = parts.filter((p) => p.id.startsWith('rock202-stand-'));
  assert.equal(gap(rocks, 278, region.height(278, 567) + 1, 567), 0);
  // Higher up this hillside the second course of a spire used to reach a soldier's shoulders.
  const bank = { x: -102.11776, z: -489.78594 },
    slope = partsWithin(region, bank, 40, (p) => Math.hypot(p.x - bank.x, p.z - bank.z) < 40);
  assert.ok(gap(slope, bank.x, region.height(bank.x, bank.z) + 1.6, bank.z) > 0.5);
  const contacts = (far: boolean) => {
    const solids: Stand[] = [];
    outcrops(
      () => {},
      region,
      worn(region),
      256,
      512,
      128,
      202,
      far,
      (s) => solids.push(s),
    );
    return solids;
  };
  assert.deepEqual(contacts(false), contacts(true));
});

test('the foot and the crown of a leaning outcrop follow the same faces as its near mesh', () => {
  const layers = [-2, 6, 13, 20].map((y) =>
    Array.from({ length: 8 }, (_, i): Point => [
      8 * Math.cos((Math.PI * i) / 4) + y * 0.5,
      y,
      6 * Math.sin((Math.PI * i) / 4),
    ]),
  );
  const solids: Stand[] = [],
    sides: Point[][] = [];
  rockContacts(
    layers,
    127,
    () => 0,
    0,
    20,
    0,
    'stone',
    (s) => solids.push(s),
  );
  hewn({ quad: (a, b, c, d) => void sides.push([a, b, c, d]), tri() {} }, layers, () => 0, 0, 127);
  assert.ok(solids.length <= 35);
  for (const y of [1, 7.5, 12.5, 17.5]) {
    assert.equal(gap(solids, y * 0.5, y, 0), 0);
    const rim: number[] = [];
    for (const face of sides)
      for (const a of face)
        for (const b of face) {
          if (a[1] > y || b[1] <= y) continue;
          const t = (y - a[1]) / (b[1] - a[1]);
          rim.push(a[0] + a[2] + t * (b[0] + b[2] - a[0] - a[2]));
        }
    const edge = Math.max(...rim);
    for (const solid of solids)
      if (Math.abs(solid.y - y) < solid.h / 2) {
        const over = solid.x + solid.z + (solid.w + solid.d) / 2 - edge;
        assert.ok(over / Math.SQRT2 < 0.55, `protrudes at ${y} m`);
      }
  }
  assert.ok(gap(solids, 13, 1, 0) > 2);
  assert.ok(gap(solids, -3, 17.5, 0) > 2);
});

test('a rotated arch keeps the path open and the roof and pillars solid', () => {
  const angle = 0.65,
    c = Math.cos(angle),
    s = Math.sin(angle),
    arch = { x: 0, z: 0, y: 0, c, s, width: 3.8, depth: 4.1, rise: 4.2, seed: 169, shape: 'arch' as const };
  const solids: Stand[] = [];
  const op = { height: () => 0, province: bastion };
  shelterStone(op, arch, undefined, false, (p) => solids.push(p));
  for (let v = -6; v < 7; v++) assert.ok(gap(solids, v * s, 1, v * c) > 2);
  assert.equal(gap(solids, 0, 4.5, 0), 0);
  for (const u of [-5.5, 5.5]) assert.equal(gap(solids, u * c, 1, -u * s), 0);
});
