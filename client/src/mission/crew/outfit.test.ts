import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART, type ArtName } from '../../platform/art.ts';
import { metalColour } from '../../platform/weaponEnamel.ts';
import { bladeAtlas } from '../arms/bladeAtlas.ts';
import { actorIndex, decodeActor } from './actorBank.ts';
import { bladeOutfit } from './bladeOutfit.ts';
import { combatBank, fieldAtlas } from './fieldAtlas.ts';
import { courtCut } from '../../../../shared/crew/look.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
import { attireFrom, style, type Ramp } from './look.ts';
import { nativeHead, validateRig, wardrobe, type Rig } from './native.ts';
import { combatWords, dressing, garment } from './outfit.ts';
import { travelAtlas } from './travelAtlas.ts';
import { character } from './uniform.ts';

test('cloth can change cut beneath the gun, grips, face and muzzle light', () => {
  // One shared scanline. Five visible materials, a narrower cuff and an empty
  // texel where the new sleeve can widen beyond the original silhouette.
  const old = 0xff151515;
  const native = 0xff46352a;
  const barrel = metalColour(native);
  const lens = 0xff6f4551;
  const other = 0xff3f362d;
  const face = 18 * 96 + 48;
  // prettier-ignore
  const palette = new Uint32Array([
    old, garment, 0,
    native, 0, 0,
    old, 1, 0,
    old, garment | face, 0,
    old, garment, 0x80ffffff,
    0, 0, 0,
    barrel, 0, 0,
    lens, 0, 0,
    other, 0, 0,
    native, garment, 0,
  ]);
  const rows = new Uint16Array([0, 11 << 8, 0, 1, 2, 3, 4, 0, 5, 6, 7, 8, 9, 0]);
  const frames = new Uint32Array(81 * 8);
  frames[0] = 9 | (11 << 8);
  frames[1] = 1;
  const clips = { Ready: { start: 0, moving: false, ms: [0], fires: [] } };
  const header = Buffer.alloc(256, 32);
  header.writeUInt32LE(header.length);
  const gun = 'Sentry/2';
  header.write(
    JSON.stringify({ gun, clips, count: 8, rows: rows.length, colours: palette.length / 3, joints: combatWords }),
    4,
  );
  const bytes = Buffer.concat([
    header,
    Buffer.from(frames.buffer),
    Buffer.from(rows.buffer),
    Buffer.from(palette.buffer),
    Buffer.alloc(8 * combatWords * 2),
  ]);
  const atlas = combatBank(new Uint8Array(bytes).buffer, [gun], ['Ready']);
  const head = new Uint32Array(96 * 80);
  head[face] = 0xff778899;
  const skin: Ramp = ['#abcdef', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000'];
  const coat = 0xff000000;
  const dress = () => {
    const result = new Uint32Array(96 * 80).fill(coat, 0, 7);
    result[5] = 0;
    return result;
  };
  const { pixels, muzzle } = atlas.cell(gun, 'Ready', 0, -1, 0, head, skin, undefined, dress);
  const finishes = new Set<number>();
  for (const finish of ['dusk', 'glacier', 'solar'] as const) {
    const painted = atlas.cell(gun, 'Ready', 0, -1, 0, head, skin, undefined, dress, finish);
    assert.deepEqual(painted.muzzle, muzzle);
    finishes.add(painted.pixels[1]!);
    assert.notEqual(painted.pixels[1], barrel);
    assert.equal(painted.pixels[1], metalColour(native, finish));
    assert.equal(painted.pixels[7], painted.pixels[1], 'both generations of actor art take the same finish');
    painted.pixels[1] = painted.pixels[7] = barrel;
    assert.deepEqual(painted.pixels, pixels);
  }
  assert.equal(finishes.size, 3);
  assert.deepEqual(muzzle, [9, 11]);
  assert.deepEqual([...pixels.slice(0, 7)], [coat, barrel, 0xffefcdab, head[face], 0xff808080, 0, coat]);
  assert.deepEqual([...pixels.slice(7, 11)], [barrel, lens, other, 0]);
  for (const finish of [undefined, 'solar'] as const) {
    const plain = atlas.cell(gun, 'Ready', 0, -1, 0, head, skin, undefined, undefined, finish);
    assert.equal(plain.pixels[0], old);
    assert.equal(plain.pixels[10], native, 'a tagged garment sharing a metal swatch is untouched');
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const read = (name: ArtName) => readFileSync(join(stage, ART[name][0]));
  const inflate = (name: ArtName) => new Uint8Array(inflateSync(read(name))).buffer;
  const rig = validateRig(JSON.parse(read('mission/crew/rig').toString()) as Rig);
  const skin = (JSON.parse(read('mission/crew/skin').toString()) as Ramp[])[2]!;
  // All distinct Commander cuts, each faction's attire and the coat of a Union.
  const outfits = [0, 1, 2, 4, ...Object.values(courtCut), ...[0, 1, 2, 3].map((faction) => attireFrom + faction)];
  const mark = { base: 3, mark: 8, tint: 0, pattern: 2, accent: 4, metal: 1, frame: 2 };
  const uniforms = [...outfits.map((outfit) => ({ outfit })), { outfit: courtCut.reach, mark }].map(
    ({ outfit, mark }: { outfit: number; mark?: Sigil }) => {
      const kit = wardrobe(style({ outfit, skin: 2, headset: 1 }));
      const draw = character(rig, kit, mark);
      const heads = Array.from({ length: 8 }, (_, dir) => nativeHead(rig, kit, dir));
      return { draw, heads, dress: dressing(rig, draw), melee: bladeOutfit(rig, kit, draw, heads, mark) };
    },
  );

  test('a Union’s coat leaves the face and hands of its wearer alone and stays inside the cell', () => {
    const plain = uniforms[outfits.indexOf(courtCut.reach)]!;
    const tones = new Set(rig.skin[2]!.map(([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0));
    const { draw } = uniforms.at(-1)!;
    let seen = 0;
    for (const clip of ['idle', 'walk', 'sprint', 'salute', 'talk', 'wave'] as const)
      for (let dir = 0; dir < 8; dir++) {
        const frame = Math.min(3, rig.timing[clip].frames - 1);
        const coat = draw(clip, frame, dir),
          other = plain.draw(clip, frame, dir);
        const edge = coat.filter((_, i) => i < 96 || i >= 96 * 79 || i % 96 === 0 || i % 96 === 95);
        assert.ok(edge.every((pixel) => !pixel));
        let skin = 0,
          kept = 0;
        for (const [i, pixel] of other.entries())
          if (tones.has(pixel)) {
            skin++;
            kept += Number(coat[i] === pixel);
          }
        // The turned cuff lies over the edge of each wrist, and never over the hand.
        assert.ok(skin - kept < 8, `${clip} ${dir}: ${kept} of ${skin}`);
        seen += kept;
      }
    assert.ok(seen > 700, String(seen));
  });
  const distinct = (sample: (uniform: (typeof uniforms)[number]) => Uint32Array) => {
    const frames = uniforms.map(sample);
    for (const [i, frame] of frames.entries())
      for (const other of frames.slice(0, i)) {
        let changed = 0;
        for (let j = 0; j < frame.length && changed <= 100; j++) if (other[j] !== frame[j]) changed++;
        assert.ok(changed > 100);
      }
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

  test('native weapons keep their paint in low poses without repainting skin, the pack or an empty grip', () => {
    const bank = travelAtlas(inflate('mission/crew/travel'));
    const { heads, dress } = uniforms[0]!;
    for (const gun of ['Crimson', 'Dorset', 'Jovian', 'Saturnian'] as const) {
      for (const clip of ['low', 'ads', 'creep', 'reload', 'slide', 'jump', 'boost'] as const) {
        const frame = Math.floor(bank.frames(gun, clip) / 2);
        const head = heads[2]!;
        const visible = new Uint8Array(head.length);
        const args = [gun, clip, 2, frame, head, skin, visible, dress] as const;
        const base = bank.cell(...args);
        const painted = bank.cell(...args, 'nebula', 11);
        const label = gun + '/' + clip;
        assert.deepEqual(painted.muzzle, base.muzzle, label);
        const initial = painted.pixels.slice();
        assert.notDeepEqual(initial, base.pixels, label);
        painted.repaint?.(32);
        for (const [i, c] of base.pixels.entries()) if (!c || visible[i]) assert.equal(painted.pixels[i], c, label);
        painted.repaint?.(11);
        assert.deepEqual(initial, painted.pixels, label);
      }
    }
    for (const gun of [null, 'Gatling'] as const) {
      const args = [gun, 'boost', 2, 10, heads[2]!, skin, undefined, dress] as const;
      assert.deepEqual(bank.cell(...args, 'nebula', 4), bank.cell(...args));
    }
    // The only colours on both the powered pack and Horizon's steel must stay on the pack.
    for (let dir = 0; dir < 8; dir++) {
      const args = ['boost', dir, 12, heads[dir]!, skin, undefined, dress] as const;
      const pack = new Set(bank.cell(null, ...args).pixels);
      const normal = bank.cell('Jovian', ...args);
      const painted = bank.cell('Jovian', ...args, 'faultline', 3);
      for (const [i, pixel] of normal.pixels.entries()) if (pack.has(pixel)) assert.equal(painted.pixels[i], pixel);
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
