import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { meleeIds } from '../../../../shared/crew/melee.ts';
import { meleeStats } from '../../../../shared/crew/meleeStats.ts';
import type { BladeState } from '../../platform/armory.ts';
import { ART } from '../../platform/art.ts';
import { accents, meleeArt } from '../../platform/meleeArt.ts';
import { bladeAtlas } from './bladeAtlas.ts';
import { cutBox, paintCut } from './bladeMargin.ts';
import { mountEdge, soldierEdge } from './bladeProfile.ts';
import { bladeImpact, bladeView } from './bladeReach.ts';

const fitted = ['shiv', 'cleaver', 'estoc'] as const;
const attack = ['quick', 'light1', 'light2', 'light3', 'heavy', 'sprint', 'aerial'] as const;

test('all four flat profiles use local steel and the correct foundry light', () => {
  for (const foundry of ['Crimson', 'Dorset', 'Jovian', 'Saturnian'] as const) {
    const rack = meleeIds.map((id) => meleeArt(id, foundry));
    assert.equal(new Set(rack).size, 4);
    for (const picture of rack) {
      assert.match(picture, /viewBox="0 0 144 40"/);
      assert.ok(picture.includes(accents[foundry]));
      assert.doesNotMatch(picture, /undefined|<image|href|script/);
    }
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const bytes = Uint8Array.from(inflateSync(readFileSync(join(stage, ART['mission/arms/blade'][0]))));
  const atlas = bladeAtlas(bytes.buffer);
  const indexed = Uint32Array.from({ length: 256 }, (_, i) => i);
  const front = new Uint32Array(192 * 108);
  const { w, h, top, left } = cutBox;
  const full = new Uint32Array(w * h);
  const keys = [55, 6, 15, 24, 65, 77, 87];
  test('each of 21 new strikes holds on real 66 ms boundaries and puts its first spark on the cutting edge', () => {
    for (const melee of fitted)
      for (const [n, action] of attack.entries()) {
        const duration = meleeStats[melee][action][0];
        const contact = Math.ceil((0.46 * duration) / 66) * 66;
        const at = (ms: number): BladeState => ({
          melee,
          action,
          p: ms / duration,
          drawn: action !== 'quick',
          linkIn: false,
          linkOut: false,
          connected: true,
          ready: false,
          impactMs: Math.max(0, ms - 0.46 * duration),
        });
        let last = -1;
        for (let ms = 0; ms < duration; ms++) {
          const { key } = atlas.sample(atlas.stepped(at(ms)), false, 0);
          if (key !== last) assert.equal(ms % 66, 0, melee + '/' + action);
          last = key;
        }
        assert.ok(atlas.impactAge(at(contact - 1))! < 0);
        assert.ok(atlas.impactAge(at(contact + 0.001))! >= 0);
        const { key } = atlas.sample(atlas.stepped(at(contact)), false, 0);
        assert.equal(key, keys[n]);
        for (const hand of [1, 6]) {
          const ramp = atlas.handRamp(hand, 'Dorset', false);
          atlas.front(front, key, hand, indexed);
          paintCut(full, front, key, ramp, hand === 6, false);
          const spot = mountEdge(full, front, key, ramp, melee);
          assert.ok(spot, melee + '/' + action);
          for (const edge of [
            { w: 768, h: 432 },
            { w: 1024, h: 576 },
            { w: 1728, h: 720 },
          ]) {
            const view = bladeView(edge, key, spot);
            const [cx, cy] = bladeImpact(edge, action);
            const x = Math.floor(
              ((cx - view.x + Math.round((left * view.width) / 192)) * w) / Math.round((w * view.width) / 192),
            );
            const y = Math.floor(
              ((cy - view.y + Math.round((top * view.height) / 108)) * h) / Math.round((h * view.height) / 108),
            );
            assert.equal(full[y * w + x], ramp[23], melee + '/' + action);
          }
        }
      }
  });
  test('the same hands and guard remain under each profile and reduced motion keeps the air clear', () => {
    for (const hand of [2, 6]) {
      const ramp = atlas.handRamp(hand, 'Crimson', true);
      const guard = new Set<string>();
      for (let key = 0; key < 93; key++) {
        atlas.front(front, key, hand, indexed);
        for (const id of fitted) {
          paintCut(full, front, key, ramp, hand === 6, false);
          const before = full.slice();
          mountEdge(full, front, key, ramp, id);
          if (key === 0) guard.add(full.join());
          for (let i = 0; i < front.length; i++) {
            const ink = front[i]!;
            if (!ink || (ink > 16 && ink < 31) || ink > 53) continue;
            const p = (top + Math.floor(i / 192)) * w + left + (i % 192);
            if (full[p] !== before[p]) assert.fail('grip changed in ' + key + ' on ' + id);
          }
          assert.ok(!full.some((c) => c && c >>> 24 !== 255));
        }
      }
      assert.equal(guard.size, 3);
    }
  });
  test('third person respects both hands, coats, slung rifles and all eight directions', () => {
    const dst = new Uint32Array(96 * 80),
      tags = new Uint8Array(dst.length),
      sheet = new Uint8Array(dst.length);
    const hand = atlas.handRamp(6, 'Jovian', false),
      body = atlas.bodyRamp(6, 3, 'Jovian', false);
    for (let dir = 0; dir < 8; dir++) {
      const guard = new Set<string>();
      for (const row of [0, 36, 59, 74, 79, 108, 134, 153, 169, 189, 205, 219, 227]) {
        for (const id of fitted) {
          atlas.soldier(dst, row, dir, body, tags, sheet);
          const original = dst.slice();
          const owner = tags.slice();
          soldierEdge(dst, tags, sheet, hand, id);
          if (row === 0) guard.add(dst.join());
          for (let i = 0; i < dst.length; i++) {
            if (original[i] && owner[i]! >= 2 && original[i] !== dst[i])
              assert.fail('outfit changed in ' + row + '/' + dir);
          }
        }
      }
      assert.equal(guard.size, 3);
    }
  });
} else test('melee on the staged blade sheet', { skip: 'needs STARGRIM_REFERENCE' });
