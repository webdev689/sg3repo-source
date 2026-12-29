import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import type { BladeState } from '../../platform/armory.ts';
import { ART } from '../../platform/art.ts';
import { bladeAtlas } from './bladeAtlas.ts';
import { cutBox, paintCut } from './bladeMargin.ts';
import { bladeImpact, bladeView, striking } from './bladeReach.ts';

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const bytes = inflateSync(readFileSync(join(stage, ART['mission/arms/blade'][0])));
  const atlas = bladeAtlas(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const indices = Uint32Array.from({ length: 256 }, (_, i) => i);
  const { w, h, left, top } = cutBox;
  const raw = new Uint32Array(192 * 108);
  const dst = new Uint32Array(w * h);
  const at = (x: number, y: number) => dst[(y + top) * w + x + left]!;
  const attacks = Array.from({ length: 93 }, (_, n) => n).filter(striking);
  const skin = (ink: number) => ink >= 1 && ink <= 16;
  const bare = (i: number) => skin(raw[i]!) && skin(raw[i - 1]!);

  test('a strike keeps the two original hand drawings, including the reduced motion inks', () => {
    for (const hand of [2, 6])
      for (const steady of [false, true]) {
        const ramp = atlas.handRamp(hand, hand === 6 ? 'Saturnian' : 'Crimson', steady);
        const source = new Uint32Array(raw.length);
        const preserved = new Uint32Array(raw.length);
        for (const key of attacks) {
          atlas.front(source, key, hand, ramp);
          atlas.front(raw, key, hand, indices);
          paintCut(dst, raw, key, ramp, hand === 6);
          for (let y = 0; y < 108; y++) {
            const start = (y + top) * w + left;
            preserved.set(dst.subarray(start, start + 192), y * 192);
          }
          // A row at a time, with no new ink inside the original picture but the rim a bare arm runs on past.
          assert.ok(
            preserved.every((colour, i) => colour === source[hand === 2 && i % 192 === 191 && bare(i) ? i - 1 : i]),
            'changed drawing ' + key,
          );
          if (steady) assert.ok(!dst.some((colour) => colour !== 0 && colour >>> 24 !== 255), 'trail on ' + key);
        }
      }
  });

  test('a bare forearm runs on past the picture without a line across it', () => {
    for (const key of [25, 26, 27, 56, 66, 67, 68, 69, 70, 77, 78, 79]) {
      atlas.front(raw, key, 2, indices);
      paintCut(dst, raw, key, indices, false);
      // How many inks the skin changes by from each column to the next, on the whole of the arm.
      const step = (x: number) => {
        const pairs = Array.from({ length: 140 }, (_, y) => [at(x, y), at(x + 1, y)] as const);
        const both = pairs.filter(([a, b]) => skin(a) && skin(b));
        return both.reduce((sum, [a, b]) => sum + Math.abs(a - b), 0) / both.length;
      };
      assert.ok(Math.max(step(190), step(191)) < 1, 'a line across ' + key + ': ' + step(190) + ', ' + step(191));
    }
  });

  const screens = [
    [768, 432],
    [768, 511],
    [768, 576],
    [768, 768],
    [935, 432],
    [1056, 432],
    [2304, 432],
  ] as const;

  test('the first visible hit meets the lit cutting edge on each sheet and every screen', () => {
    for (const [action, length, hit] of [
      ['quick', 510, 235],
      ['light1', 420, 195],
      ['light2', 390, 180],
      ['light3', 550, 255],
      ['heavy', 950, 440],
      ['sprint', 650, 300],
      ['aerial', 790, 365],
    ] as const) {
      const contact = Math.ceil(hit / 66) * 66;
      const move: BladeState = {
        action,
        drawn: action !== 'quick',
        linkIn: false,
        linkOut: false,
        ready: false,
        connected: true,
        p: (contact + 0.1) / length,
        impactMs: contact - hit,
      };
      const { key } = atlas.sample(atlas.stepped(move), false, 0);
      assert.ok(atlas.impactAge({ ...move, p: hit / length, impactMs: 0 })! < 0);
      assert.ok(atlas.impactAge(move)! >= 0);
      for (const hand of [2, 6]) {
        const ramp = atlas.handRamp(hand, 'Crimson', false);
        atlas.front(raw, key, hand, indices);
        paintCut(dst, raw, key, ramp, hand === 6);
        for (const [sw, sh] of screens) {
          const edge = { w: sw, h: sh };
          const view = bladeView(edge, key);
          const [cx, cy] = bladeImpact(edge, action);
          // Undo the integer-rounded destination of the padded canvas, including the margins.
          const sx = view.width / 192,
            sy = view.height / 108;
          const i = Math.floor(((cx - view.x + Math.round(left * sx)) * w) / Math.round(w * sx));
          const j = Math.floor(((cy - view.y + Math.round(top * sy)) * h) / Math.round(h * sy));
          assert.equal(dst[j * w + i], ramp[23], action + ' on ' + sw + ' x ' + sh);
        }
      }
    }
  });

  test('the plunge retains its point through both follow-through poses', () => {
    for (const [key, end] of [
      [87, 120],
      [88, 136],
      [89, 135],
      [90, 120],
    ] as const) {
      const ramp = atlas.handRamp(2, 'Dorset', false);
      atlas.front(raw, key, 2, indices);
      paintCut(dst, raw, key, ramp, false);
      const row = (top + end) * w;
      assert.equal(dst.subarray(row, row + w).filter((p) => p === ramp[23]).length, 1);
      for (const [sw, sh] of screens) {
        const view = bladeView({ w: sw, h: sh }, key);
        assert.ok(view.y + ((end + 1) * view.height) / 108 <= sh - 5);
      }
    }
  });

  test('the cross carries its lower edge past the crop, with one taper on the upper trail', () => {
    for (const foundry of ['Crimson', 'Dorset', 'Jovian', 'Saturnian'] as const) {
      const ramp = atlas.handRamp(2, foundry, false);
      atlas.front(raw, 6, 2, indices);
      paintCut(dst, raw, 6, ramp, false);
      assert.equal(at(-4, 17), ramp[23]);
      assert.equal(at(-4, 13), ramp[17]);
      assert.ok(at(78, -4) >>> 24 > 0);
      assert.equal(at(72, -4), 0);
    }
  });

  test('the heavy wind-up raises the guard and keeps the two wrists attached', () => {
    for (const [sw, sh] of screens) {
      const edge = { w: sw, h: sh };
      const rise = [59, 60, 61, 62].map((key) => bladeView(edge, key).y);
      assert.ok(rise[0]! > rise[1]! && rise[1]! > rise[2]!);
      assert.deepEqual(rise.slice(-2), [0, 0]);
    }
    for (const hand of [2, 6]) {
      const ramp = atlas.handRamp(hand, 'Jovian', false);
      atlas.front(raw, 61, hand, indices);
      paintCut(dst, raw, 61, ramp, hand === 6);
      assert.ok(!dst.subarray(0, top * w).some(Boolean));
      for (const y of [108, 145, 180, 218]) {
        let runs = 0;
        for (let x = 0; x < 270; x++) if (at(x, y) && !at(x - 1, y)) runs++;
        assert.equal(runs, 2, 'both arms reach past row ' + y);
      }
    }
  });

  test('every exposed edge of a grip or blade continues past the crop on both sheets', () => {
    for (const hand of [2, 6]) {
      const ramp = atlas.handRamp(hand, 'Jovian', true);
      for (const key of attacks) {
        atlas.front(raw, key, hand, indices);
        paintCut(dst, raw, key, ramp, hand === 6);
        for (const [sw, sh] of screens) {
          const screen = { w: sw, h: sh };
          const { x, y, width, height } = bladeView(screen, key);
          const continues = (i: number, j: number, dx: number, dy: number) => {
            if (!at(i, j)) return;
            for (let n = -2; n <= 2; n++) if (at(i + dx + n * dy, j + dy + n * dx)) return;
            assert.fail('cut off at ' + i + ',' + j + ' on pose ' + key + ' hand ' + hand);
          };
          for (let i = 0; i < 192; i++) {
            if (y > 0) continues(i, 0, 0, -1);
            if (y + height < screen.h) continues(i, 107, 0, 1);
          }
          for (let j = 0; j < 108; j++) {
            if (x > 0) continues(0, j, -1, 0);
            if (x + width < screen.w) continues(191, j, 1, 0);
          }
        }
      }
    }
  });
} else test('the margins of the staged blade', { skip: 'needs STARGRIM_REFERENCE' });
