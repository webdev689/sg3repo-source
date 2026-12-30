import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footPrint, handPrint } from './guardianDigits.ts';
import { sculpt } from './guardianMesh.ts';
import { localNode, worldNode } from './guardianNodes.ts';
import { pose } from './guardianPose.ts';
import { Sculpt } from './guardianSculpt.ts';
import type { Point } from '../render/g.ts';
const sites: Point[] = [
  [56 / 208, 1 - 64 / 172, 13.6 / 172],
  [152 / 208, 1 - 64 / 172, 13.6 / 172],
  [0.5, 1 - 110 / 172, 13.6 / 172],
];
const unit = 4.6 / 172;
const native = sites.map(localNode);
const forms = ['bulwark', 'ravager', 'amalgamation', 'tyrant'] as const;
function close(a: number, b: number, limit = 1e-6) {
  assert.ok(Math.abs(a - b) < limit, a + ' vs ' + b);
}
test('a shoulder turns with its owner, and a rear view reverses its screen side without exchanging its identity', () => {
  const p = native[0]!,
    origin: Point = [13, 4, 27];
  const [x, y, z] = worldNode(p, origin, 0, unit);
  close(x, 13 - 48 * unit);
  close(y, 4 + 103 * unit);
  close(z, 27 + 29 * unit);
  const [east, , south] = worldNode(p, origin, Math.PI / 2, unit);
  close(east, 13 + 29 * unit);
  close(south, 27 + 48 * unit);
  close(worldNode(p, origin, Math.PI, unit)[0], 13 + 48 * unit);
  close(native[2]![1], 58);
  close(native[2]![2], 35);
});
test('the six attacks meet the ground on frame nine with every surviving hand', () => {
  for (const form of forms)
    for (let mask = 0; mask < 4; mask++)
      for (let phase = 0; phase < 6; phase++) {
        const before = pose('attack', 8 / 24, mask, native, form, phase);
        const at = pose('attack', 9 / 24, mask, native, form, phase);
        for (const [i, a] of at.arms.entries()) {
          if (mask === 1 << i) continue;
          assert.ok(handPrint(before, before.arms[i]!)[1] > 1);
          const [x, y, z] = handPrint(at, a);
          close(Math.abs(x), mask === 3 ? 56.5 : mask === 0 ? 53.5 : 49.75);
          close(y, 0);
          close(z, 42);
        }
      }
});
test('four planted ankles oppose the distance traveled in a forward, lateral, diagonal or reverse step', () => {
  for (const gait of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const distance = (2 * (1 - 0.64 * Math.abs(Math.sin(gait)))) / 32;
    for (let i = 0; i < 32; i++) {
      const a = pose('walk', i / 32, 0, native, 'ravager', 0, gait),
        b = pose('walk', (i + 1) / 32, 0, native, 'ravager', 0, gait);
      let planted = 0;
      for (const [j, l] of a.legs.entries()) {
        const next = b.legs[j]!;
        if (l.flight > 0 || next.flight > 0) continue;
        const x = next.ankle[0] - l.ankle[0],
          z = next.ankle[2] - l.ankle[2];
        close(x * unit, -distance * Math.sin(gait));
        close(z * unit, -distance * Math.cos(gait));
        assert.ok(footPrint(a, l).every(Number.isFinite));
        planted++;
      }
      assert.ok(planted >= 1);
    }
  }
});
test('the four articulated bodies stay finite inside the culling volume from breach to both collapses', () => {
  const pen = new Sculpt(),
    fingerprints = new Set<number>();
  for (const form of forms) {
    for (const [action, time, mask] of [
      ['idle', 0, 0],
      ['walk', 0.75, 1],
      ['windup', 0.9, 2],
      ['attack', 9 / 24, 3],
      ['death', 0.6, 3],
      ['deathR', 1, 3],
    ] as const) {
      sculpt(pen, { sites, action, time }, form, mask, 5, Math.PI / 3);
      const v = pen.vertices();
      assert.equal(v.length % 24, 0);
      assert.ok(v.length > 24 * 1000 && v.length < 24 * 15000);
      if (action === 'idle') fingerprints.add(v.length);
      for (let i = 0; i < v.length; i += 8) {
        const x = v[i]!,
          y = v[i + 1]!,
          z = v[i + 2]!;
        if (!(x >= -160 && x <= 160 && y >= 0 && y <= 210 && z >= -160 && z <= 180))
          assert.fail(form + ' ' + action + ' lies beyond the rig');
      }
    }
  }
  assert.equal(fingerprints.size, 4);
});

test('the three strains add distinct moving silhouettes while leaving every aimed node intact', () => {
  const pen = new Sculpt();
  for (const form of forms) {
    const sizes = new Set<number>();
    for (const [action, time, mask] of [
      ['idle', 0, 0],
      ['attack', 9 / 24, 2],
      ['deathR', 1, 3],
    ] as const) {
      const frame = { action, time, sites };
      const original = sculpt(pen, frame, form, mask, 3, 0);
      const base = pen.vertices().length;
      for (const strain of ['cinder', 'crystal', 'hollow'] as const) {
        const rig = sculpt(pen, frame, form, mask, 3, 0, strain);
        assert.deepEqual([rig.left, rig.right, rig.core], [original.left, original.right, original.core]);
        const extra = pen.vertices().subarray(base);
        assert.ok(extra.length > 0 && extra.length % 24 === 0);
        sizes.add(extra.length);
        for (let i = 0; i < extra.length; i += 8) {
          if (!(
            Math.abs(extra[i]!) <= 160 &&
            extra[i + 1]! >= 0 &&
            extra[i + 1]! <= 210 &&
            Math.abs(extra[i + 2]!) <= 160
          ))
            assert.fail(form + ' ' + strain + ' overran the host volume');
        }
      }
    }
    assert.equal(sizes.size, 3);
  }
});

test('the Vault guardian unfolds each wrist, roars and settles on Expedition idle without sliding its feet', () => {
  const at = (i: number) => pose('awaken', i / 81, 0, native, 'bulwark');
  const sleeping = at(0),
    release = at(16),
    roar = at(34),
    impact = at(55);
  assert.ok(-release.arms[0]!.wrist[0] > release.arms[1]!.wrist[0] + 8);
  assert.ok(roar.head[1] > sleeping.head[1] + 40 && roar.jaw > 0.8);
  for (const [i, arm] of roar.arms.entries()) assert.ok(arm.wrist[1] > impact.arms[i]!.wrist[1] + 50);
  for (let frame = 1; frame < 82; frame++)
    for (const [i, leg] of at(frame).legs.entries()) assert.deepEqual(leg.ankle, sleeping.legs[i]!.ankle);
  const idle = pose('idle', 0, 0, native, 'bulwark');
  assert.deepEqual(at(81).head, idle.head);
  assert.deepEqual(at(81).arms, idle.arms);
});
