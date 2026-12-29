import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDRY_MODELS } from '../../../../shared/armory.ts';
import { metalColour, enamel, materials } from '../../platform/weaponEnamel.ts';
import { tracks } from './reflectionTracks.ts';
import { ridges } from './receiverRidges.ts';
import { shoulder, reflection } from './receiverLight.ts';
import { metalTones } from './reloadLight.ts';
import { weaponPixels } from './weaponPixels.ts';

test('twenty shoulders are in the gun camera with a separate path for each turning wrist', () => {
  assert.deepEqual(Object.keys(tracks).sort(), Object.values(FOUNDRY_MODELS).flat().sort());
  for (const list of Object.values(FOUNDRY_MODELS))
    for (const [i, name] of list.entries()) {
      const path = tracks[name]!;
      assert.equal(path.fire.length > 0, i === 4, name);
      assert.ok(path.load.length > 4 && path.load.length % 4 === 0);
      assert.equal(path.at.length, 4);
      const origin = shoulder(name, 0, 0, false, -1)!;
      const offset = shoulder(name, 76, 20, false, -1)!;
      assert.deepEqual(offset, { ...origin, x: origin.x - 152, y: origin.y - 40 });
      assert.notDeepEqual(shoulder(name, 0, 0, true, 1), origin);
      assert.ok(path.load.every(Number.isFinite));
      assert.equal(shoulder(name, 0, 0, true, path.load.length / 4), undefined);
    }
});

test('reflections follow the body through a turn and stop at the boundaries of the metal', () => {
  const keys = new Uint8Array(30 * 30).fill(12);
  const horizontal = { x: 3, y: 15, dx: 23, dy: 0, radius: 5 };
  const a = reflection(keys, 30, horizontal);
  const b = reflection(keys, 30, { x: 14, y: 3, dx: 0, dy: 23, radius: 5 });
  assert.ok(a.includes(5));
  for (let i = 0; i < keys.length; i++) assert.equal(a[i], b[(i % 30) * 30 + 29 - Math.floor(i / 30)]);
  for (const value of [0, 8, 9, 24, 29]) {
    keys.fill(value);
    assert.ok(reflection(keys, 30, horizontal).every((c) => !c));
  }
});

test('aim, reload and the unskinned side profile share the same material palette', () => {
  for (const [key] of metalTones()) {
    for (const exposure of ['aim', 'reload'] as const) {
      const src = new Uint32Array(4).fill(key);
      weaponPixels(new Uint8ClampedArray(src.buffer), 2, exposure);
      assert.equal(src[0], metalColour(key));
    }
  }
  for (const untouched of [0, 0xff72c409, 0x7f645043, 0xff554433]) assert.equal(metalColour(untouched), untouched);
});

test('all receiver strokes stay registered to a cropped body and reject disconnected highlights', () => {
  assert.deepEqual(Object.keys(ridges).sort(), Object.keys(tracks).sort());
  for (const [gun, strokes] of Object.entries(ridges)) {
    assert.ok(strokes.length);
    for (const [x0, y0, z0, x1, y1, z1, width, light] of strokes) {
      assert.ok([x0, y0, z0, x1, y1, z1, width, light].every(Number.isFinite), gun);
      assert.ok(z0 > 0 && z1 > 0 && width > 0 && light >= 1 && light <= 8);
    }
    const mark = shoulder(gun, 0, 0, false, -1)!;
    const plate = new Uint8Array(384 * 232).fill(12);
    const full = reflection(plate, 384, mark);
    const ix = full.findIndex((c) => !!c);
    assert.ok(ix >= 0, gun);
    plate.fill(0);
    plate[ix] = 12;
    assert.equal(reflection(plate, 384, mark)[ix], 0, gun);
    const clipped = reflection(new Uint8Array(320 * 212).fill(12), 320, shoulder(gun, 32, 10, false, -1)!);
    for (let y = 1; y < 211; y++)
      assert.deepEqual(
        clipped.subarray(y * 320 + 1, y * 320 + 319),
        full.subarray((y + 20) * 384 + 65, (y + 20) * 384 + 383),
        gun,
      );
  }
});

test('small bevels stay on the local material ramp, including painted steel and grips', () => {
  for (const row of materials.keys())
    for (let level = 0; level < 8; level++)
      assert.equal(enamel(row, level).spark, enamel(row, Math.min(7, level + 2)).colour);
});
