import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { skinned } from '../../platform/armory.ts';
import { ART } from '../../platform/art.ts';
import type { GunAtlas, Tile } from './firearmAtlas.ts';
import { finishMount } from './mountLight.ts';
import { splitOptic } from './opticPlate.ts';
import { refineReady } from './readyEdges.ts';
import { metalTones } from './reloadLight.ts';
import { sightFor } from './sights.ts';

const skins = ['dusk', 'glacier', 'solar'] as const;
const bytes = (pixels: Uint32Array) => new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);

test('a carried scope protects even the bright steel step in Longwatch’s lens', () => {
  // Steel 1, 2 and 6 and the violet return. The last pair is the casing.
  const sample = Uint32Array.of(0xff1d130e, 0xff31221a, 0xffb4a9a0, 0xffab768f, 0x7f512317, 0, 0xff6d5443, 0xff4b3d33);
  const plain = sample.slice();
  const guard = new Uint8Array(12);
  const mask = finishMount(bytes(plain), 2, 4, guard, { zoom: 2.25 });
  assert.ok(mask.subarray(0, 24).every((v) => !v));
  for (const finish of skins) {
    const painted = sample.slice();
    finishMount(bytes(painted), 2, 4, guard, { zoom: 2.25 }, finish);
    assert.deepEqual(painted.slice(0, 6), plain.slice(0, 6));
    for (const i of [6, 7]) assert.equal(painted[i], skinned(plain[i]!, finish) >>> 0);
  }
});

test('an opaque crossbar that meets the seal stays in the glass layer from end to end', () => {
  const sight = sightFor('Longwatch', { zoom: 2.25, turns: false, glass: [50, 50, 50] }, true)!;
  const tile = new Uint32Array(32 * 32).fill(0xff6d5443);
  for (let y = 2; y < 30; y++) tile.fill(y === 15 ? 0xff1d130e : 0x163a3a17, y * 32 + 2, y * 32 + 30);
  const { glass, frame } = splitOptic(sight, bytes(tile), 32, 32, 16, 16, 'solar');
  for (let x = 2; x < 30; x++) {
    assert.equal(new Uint32Array(glass.buffer)[15 * 32 + x], 0xff1d130e);
    assert.equal(new Uint32Array(frame.buffer)[30 * 64 + 2 * x], 0);
  }
});

const stage = process.env.STARGRIM_REFERENCE;
test(
  'every fitted sight takes the three finishes while keeping the pane, markings and glints',
  {
    skip: stage ? false : 'needs STARGRIM_REFERENCE',
  },
  async () => {
    const atlas = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/firearms'][0]), 'utf8')) as GunAtlas;
    const ramp = metalTones();
    let fittings = 0;
    for (const [name, gun] of Object.entries(atlas)) {
      const { data, info } = await sharp(Buffer.from(gun.sheet, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const source = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
      const read = ([id]: Tile) => {
        const [x, y, w, h] = gun.at[id]!;
        const pixels = new Uint32Array(w * h);
        for (let j = 0; j < h; j++) {
          const start = (y + j) * info.width + x;
          pixels.set(source.subarray(start, start + w), j * w);
        }
        return { pixels, w, h };
      };
      for (const [index, view] of gun.views.entries()) {
        const sight = sightFor(name, view, index === 0)!;
        if (sight.kind === 'iron' || sight.kind === 'projection') continue;
        const optic = view.optic!;
        const aim = optic.aim!;
        const { pixels, w, h } = read(aim);
        const cx = 96 - aim[1],
          cy = (view.turns ? 62 : 54) - aim[2];
        const factory = splitOptic(sight, bytes(pixels.slice()), w, h, cx, cy);
        const where = name + ' ' + sight.kind;
        for (const finish of skins) {
          const painted = splitOptic(sight, bytes(pixels.slice()), w, h, cx, cy, finish);
          assert.deepEqual(painted.glass, factory.glass, where);
          assert.ok(
            painted.frame.some((c, i) => c !== factory.frame[i]),
            where,
          );
        }
        // On the shipped Meridian, alpha encodes the prism. The other closed
        // lenses share raw steel keys, even where a highlight looks metallic.
        const opaque = view.zoom >= 1.5 && !(view.zoom === 2 && sight.maker === 'Saturnian');
        const check = (tile: Tile, age: number) => {
          const { pixels, w, h } = read(tile);
          const samples = new Uint8ClampedArray(16 * w * h);
          refineReady(bytes(pixels), w, h, samples);
          const native = new Uint32Array(samples.buffer);
          const mask = new Uint8Array((w + 2) * (h + 2));
          const plain = native.slice();
          const metal = new Uint32Array(finishMount(bytes(plain), 2 * w, 2 * h, mask, view, undefined, age).buffer);
          for (const finish of skins) {
            const painted = native.slice();
            finishMount(bytes(painted), 2 * w, 2 * h, mask, view, finish, age);
            let changes = 0;
            for (let i = 0; i < native.length; i++) {
              if (plain[i] === painted[i]) continue;
              const value = native[i]!;
              if (!metal[i] || value >>> 24 !== 255 || (opaque && ramp.get(value)?.material === 0))
                assert.fail(where + ' glass tinted at tile ' + tile[0] + ', pixel ' + i);
              changes++;
            }
            assert.ok(changes, where + ' missing ' + finish + ' on tile ' + tile[0]);
          }
        };
        check(optic.held!, 74);
        let age = 0;
        for (const [tick, tile] of optic.shot[0].entries()) {
          if (tile) check(tile, age);
          age += view.ms[tick]!;
        }
        for (const tile of optic.poses) if (tile) check(tile, 74);
        fittings++;
      }
    }
    assert.equal(fittings, 44);
  },
);
