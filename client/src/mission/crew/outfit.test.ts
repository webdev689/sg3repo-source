import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART, type ArtName } from '../../platform/art.ts';
import { bladeAtlas } from '../arms/bladeAtlas.ts';
import { actorIndex, decodeActor } from './actorBank.ts';
import { bladeOutfit } from './bladeOutfit.ts';
import { combatBank, fieldAtlas } from './fieldAtlas.ts';
import { attireFrom, style, type Ramp } from './look.ts';
import { nativeHead, validateRig, wardrobe, type Rig } from './native.ts';
import { combatWords, dressing, garment } from './outfit.ts';
import { travelAtlas } from './travelAtlas.ts';
import { character } from './uniform.ts';

test('cloth can change cut beneath the gun, grips, face and muzzle light', () => {
  // One shared scanline. Five visible materials, a narrower cuff and an empty
  // texel where the new sleeve can widen beyond the original silhouette.
  const old = 0xff151515;
  const barrel = 0xffb4ab83;
  const face = 18 * 96 + 48;
  // prettier-ignore
  const palette = new Uint32Array([
    old, garment, 0,
    barrel, 0, 0,
    old, 1, 0,
    old, garment | face, 0,
    old, garment, 0x80ffffff,
    0, 0, 0,
  ]);
  const rows = new Uint16Array([0, 7 << 8, 0, 1, 2, 3, 4, 0, 5, 0]);
  const frames = new Uint32Array(81 * 8);
  frames[0] = 9 | (11 << 8);
  frames[1] = 1;
  const clips = { Ready: { start: 0, moving: false, ms: [0], fires: [] } };
  const header = Buffer.alloc(256, 32);
  header.writeUInt32LE(header.length);
  header.write(JSON.stringify({ gun: 'test', clips, count: 8, rows: rows.length, colours: 6, joints: combatWords }), 4);
  const bytes = Buffer.concat([
    header,
    Buffer.from(frames.buffer),
    Buffer.from(rows.buffer),
    Buffer.from(palette.buffer),
    Buffer.alloc(8 * combatWords * 2),
  ]);
  const atlas = combatBank(new Uint8Array(bytes).buffer, ['test'], ['Ready']);
  const head = new Uint32Array(96 * 80);
  head[face] = 0xff778899;
  const skin: Ramp = ['#abcdef', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000'];
  const coat = 0xff000000;
  const dress = () => {
    const result = new Uint32Array(96 * 80).fill(coat, 0, 7);
    result[5] = 0;
    return result;
  };
  const { pixels, muzzle } = atlas.cell('test', 'Ready', 0, -1, 0, head, skin, undefined, dress);
  const finishes = new Set<number>();
  for (const finish of ['dusk', 'glacier', 'solar'] as const) {
    const painted = atlas.cell('test', 'Ready', 0, -1, 0, head, skin, undefined, dress, finish);
    assert.deepEqual(painted.muzzle, muzzle);
    finishes.add(painted.pixels[1]!);
    assert.notEqual(painted.pixels[1], barrel);
    painted.pixels[1] = barrel;
    assert.deepEqual(painted.pixels, pixels);
  }
  assert.equal(finishes.size, 3);
  assert.deepEqual(muzzle, [9, 11]);
  assert.deepEqual([...pixels.slice(0, 7)], [coat, barrel, 0xffefcdab, head[face], 0xff808080, 0, coat]);
  assert.equal(atlas.cell('test', 'Ready', 0, -1, 0, head, skin).pixels[0], old);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const read = (name: ArtName) => readFileSync(join(stage, ART[name][0]));
  const inflate = (name: ArtName) => new Uint8Array(inflateSync(read(name))).buffer;
  const rig = validateRig(JSON.parse(read('mission/crew/rig').toString()) as Rig);
  const skin = (JSON.parse(read('mission/crew/skin').toString()) as Ramp[])[2]!;
  // The Commander's three, the recruit's fatigues and each faction's attire.
  const uniforms = [0, 1, 2, 4, ...[0, 1, 2, 3].map((faction) => attireFrom + faction)].map((outfit) => {
    const kit = wardrobe(style({ outfit, skin: 2, headset: 1 }));
    const draw = character(rig, kit);
    const heads = Array.from({ length: 8 }, (_, dir) => nativeHead(rig, kit, dir));
    return { draw, heads, dress: dressing(rig, draw), melee: bladeOutfit(rig, kit, draw, heads) };
  });
  const distinct = (sample: (uniform: (typeof uniforms)[number]) => Uint32Array) => {
    const frames = uniforms.map(sample);
    for (let i = 1; i < frames.length; i++)
      for (const other of frames.slice(0, i)) assert.ok(frames[i]!.filter((ink, j) => other[j] !== ink).length > 100);
  };

  test('pickup keeps the selected back panel and skirt across the R5 range load', async () => {
    const bytes = read('mission/crew/armory');
    const entries = actorIndex(new Uint8Array(bytes.subarray(0, 2048)).buffer, bytes.length);
    const key = 'Claret/0';
    const { start, length } = entries.get(key)!;
    const atlas = await decodeActor(key, new Blob([new Uint8Array(bytes.subarray(start, start + length))]));
    const fallback = fieldAtlas(inflate('mission/crew/field'));
    for (const { heads, draw, dress } of uniforms) {
      // Manual play passes the rig's explicit hip roots, even at rest.
      const idle = draw('idle', 0, 4, rig.bones.idle[0]![4]);
      const loaded = atlas.cell(key, 'Ready', 4, -1, 0, heads[4]!, skin, undefined, dress);
      const waiting = fallback.cell('Crimson', 'Ready', 4, -1, 0, heads[4]!, skin, undefined, dress);
      for (const { pixels } of [waiting, loaded]) {
        for (let y = 31; y <= 53; y++) {
          const center = y * 96 + 48;
          assert.deepEqual(pixels.slice(center - 2, center + 3), idle.slice(center - 2, center + 3));
        }
      }
    }
    for (let dir = 0; dir < 8; dir++) {
      distinct(({ heads, dress }) => atlas.cell(key, 'Reload', dir, 5, 11, heads[dir]!, skin, undefined, dress).pixels);
      distinct(
        ({ heads, dress }) =>
          fallback.cell('Gatling', 'Sprint', dir, -1, 6, heads[dir]!, skin, undefined, dress).pixels,
      );
    }
  });

  test('draw, crouch and movement use the fitted traversal wrists and boots', () => {
    const bank = travelAtlas(inflate('mission/crew/travel'));
    for (const [weapon, action] of [
      [null, 'jump'],
      ['Crimson', 'draw'],
      ['Dorset', 'low'],
      ['Jovian', 'slide'],
    ] as const)
      for (let dir = 0; dir < 8; dir++) {
        const index = Math.floor(bank.frames(weapon, action) / 2);
        distinct(({ heads, dress }) => {
          const cell = bank.cell(weapon, action, dir, index, heads[dir]!, skin, undefined, dress);
          assert.deepEqual(cell.muzzle, bank.socket(weapon, action, dir, index));
          return cell.pixels;
        });
      }
  });

  test('the blade carries the recruit’s head and jacket without painting over grip or swing', () => {
    const bank = bladeAtlas(inflate('mission/arms/blade'));
    const ramp = bank.bodyRamp(2, 2, 'Crimson', false);
    for (const clip of ['idle', 'light1', 'heavy', 'aerial'] as const)
      for (let dir = 0; dir < 8; dir++) {
        const [base, count] = bank.mount.rows[clip];
        const row = base + Math.floor(count / 2);
        const offsets = bank.mount.offsets[row * 8 + dir]!;
        const tags = new Uint8Array(96 * 80);
        const native = new Uint32Array(96 * 80);
        bank.soldier(native, row, dir, ramp, tags);
        distinct(({ heads, melee }) => {
          const pixels = native.slice();
          const head = melee(pixels, tags, dir, offsets, -1);
          assert.ok(head.some(Boolean));
          for (let i = 0; i < pixels.length; i++) {
            if (head[i]) assert.equal(pixels[i], heads[dir]![i - offsets[0]]);
            if (tags[i] === 1 || tags[i] === 4) assert.equal(pixels[i], native[i]);
          }
          return pixels;
        });
      }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
