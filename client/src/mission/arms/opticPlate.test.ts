import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { ART } from '../../platform/art.ts';
import type { GunAtlas } from './firearmAtlas.ts';
import { splitOptic } from './opticPlate.ts';
import { sightFor } from './sights.ts';

test('the glass keeps its coating and etched references, while a custom reticle replaces the whole printed centre', () => {
  const s = sightFor('Furrow', { zoom: 2, turns: false }, false)!;
  const tile = new Uint32Array(32 * 32);
  const pane = 0x163a3a17;
  for (let y = 2; y < 30; y++) tile.fill(pane, 32 * y + 2, 32 * y + 30);
  tile[16 * 32 + 1] = 0xff302010;
  tile[16 * 32 + 16] = tile[22 * 32 + 20] = 0xffffffff;
  tile[16 * 32 + 27] = 0xff77ff50;
  const { frame, glass } = splitOptic(s, new Uint8ClampedArray(tile.buffer), 32, 32, 16, 16);
  const lens = new Uint32Array(glass.buffer);
  const metal = new Uint32Array(frame.buffer);
  assert.equal(lens[16 * 32 + 16], 0x2a3a3a17);
  assert.ok(lens.includes(0x70ddf4ff), 'a short ivory reflection on the outer glass');
  assert.ok(lens.includes(0x54bdff81), 'a jade return next to the glint');
  for (let x = -5; x < 5; x++)
    for (let y = -5; y < 5; y++) assert.equal(lens[(16 + y) * 32 + 16 + x], 0x2a3a3a17, 'clear around the aim ray');
  assert.equal(lens[22 * 32 + 20], lens[16 * 32 + 16]);
  assert.equal(lens[16 * 32 + 27], 0xff77ff50);
  assert.equal(metal[32 * 64 + 2], 0xff302010);
  assert.equal(lens[16 * 32 + 1], 0);
  assert.equal(metal[32 * 64 + 32], 0);
  assert.equal(metal[32 * 64 + 54], 0);
});

const stage = process.env.STARGRIM_REFERENCE;
test(
  'every fitted window keeps a single clear aim ray, its native seal and a distinct foundry housing',
  { skip: stage ? false : 'needs STARGRIM_REFERENCE' },
  async () => {
    const atlas = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/firearms'][0]), 'utf8')) as GunAtlas;
    const families = new Map<string, Map<string, string>>();
    let count = 0;
    for (const [name, gun] of Object.entries(atlas)) {
      const { data, info } = await sharp(Buffer.from(gun.sheet, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (const [index, v] of gun.views.entries()) {
        const s = sightFor(name, v, index === 0)!;
        if (s.kind === 'iron' || s.kind === 'projection') continue;
        const [id, left, top] = v.optic!.aim!;
        const [u, t, w, h] = gun.at[id]!;
        const cx = 96 - left,
          cy = (v.turns ? 62 : 54) - top;
        const raw = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) {
          const start = 4 * ((t + y) * info.width + u);
          raw.set(data.subarray(start, start + w * 4), y * w * 4);
        }
        const { frame, glass, across, down } = splitOptic(s, raw, w, h, cx, cy);
        const where = name + ' ' + s.kind;
        assert.ok(across >= 12 && down >= 11, where);
        for (const dx of [-1, 0])
          for (const dy of [-1, 0]) {
            const alpha = glass[4 * ((cy + dy) * w + cx + dx) + 3]!;
            assert.ok(alpha >= 32 && alpha < 60, where + ' clear under live mark');
            assert.equal(frame[4 * ((cy + dy) * 4 * w + 2 * (cx + dx)) + 3], 0, where + ' bore obstructed');
          }
        if (s.kind === 'scope')
          assert.ok(Math.abs(across - v.glass![0]) <= 4 && Math.abs(down - v.glass![0]) <= 4, where);
        // Rouge and Solstice share the same width and eye position. Compare their
        // actual contours, including the opening and the foot of the mount.
        const shapes = families.get(s.kind) ?? new Map<string, string>();
        const contour = frame.filter((_, i) => i % 4 === 3);
        const shape = createHash('sha256').update(contour).digest('hex');
        assert.equal(shapes.get(shape) ?? s.maker, s.maker, where);
        shapes.set(shape, s.maker);
        families.set(s.kind, shapes);
        count++;
      }
    }
    assert.equal(count, 44);
    for (const [kind, shapes] of families) assert.equal(new Set(shapes.values()).size, 4, kind);
  },
);
