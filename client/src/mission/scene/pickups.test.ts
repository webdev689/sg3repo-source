import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemCell, itemSide, lootColor, lootIcon, lootName, lootTier } from '../../platform/loot.ts';
import { pickupCue, type Receipt } from '../loot.ts';
import { projection, unitOrigin } from '../wrist.ts';
import type { Ctx } from './frame.ts';
import {
  clearPickups,
  motion,
  notices,
  pickupAmount,
  pickupLabel,
  squadFeedBounds,
  wristFeedBounds,
} from './pickups.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { squadLayout } from './squadHud.ts';

const first: Receipt = { id: 12, at: 4.5, kind: 'credits', count: 9, tier: 0 };
const merged = { ...first, id: 16, at: 6, count: 16 };
const gear: Receipt = { id: 22, at: 6, kind: 'medkit', tier: 2, count: 1 };

test('the pickup feed uses DM and fits the amount beside a label or in a wrist tile', () => {
  const lines: string[] = [];
  const pen = {
    font: '',
    measureText: (s: string) => ({ width: s.length * 8 }),
    fillText(s: string, x: number, _y: number, width: number) {
      assert.ok(this.measureText(s).width <= width);
      assert.equal(x - width, 30);
      lines.push(s);
    },
  };
  for (const [count, width] of [
    [4294967295, 120],
    [4294967295, 54],
    [4294967295, 42],
    [99999, 42],
    [120, 42],
  ] as const)
    pickupAmount(pen as unknown as Ctx, count, 30 + width, 18, 14, width);
  assert.equal(pen.font, '14px DM, monospace');
  assert.deepEqual(lines, ['+4,294,967,295', '+4.2B', '+4.2B', '+99K', '+120']);
});

test('only a fresh acquisition plays foley, once per batch, even when a currency stack is renewed', () => {
  const initial = { drops: [], receipts: [first] };
  const later = { drops: [], receipts: [merged] };
  const both = { drops: [], receipts: [gear, merged] };
  assert.equal(pickupCue(initial, undefined, first.at), 'equip');
  assert.equal(pickupCue(initial, initial, first.at), undefined);
  assert.equal(pickupCue(later, initial, merged.at), 'equip');
  assert.equal(pickupCue(both, initial, merged.at), 'supply');
  assert.equal(pickupCue(both, both, merged.at), undefined);
  const ammo = { drops: [], receipts: [{ ...gear, id: 31, kind: 'ammo' as const, tier: 0, count: 150 }] };
  assert.equal(pickupCue(ammo, undefined, gear.at), 'supply');
  assert.equal(pickupCue(later, undefined, merged.at + 1), undefined);
  assert.equal(pickupCue(undefined, later, 7), undefined);
});

test('the field feed reads the combined quantity once and preserves separate gear copies', () => {
  const second = { ...gear, id: 25, at: 6.2 };
  const snapshot = Object.freeze([gear, merged, second]);
  assert.deepEqual(notices(snapshot, 7, false), [second, gear, merged]);
  assert.deepEqual(notices(snapshot, 7, true), [second, gear, merged]);
  assert.deepEqual(notices(snapshot, 10.95, false), [second]);
  assert.deepEqual(notices(snapshot, 11.11, false), []);
  assert.deepEqual(notices(snapshot, 1, false), []);
});

test('a burst keeps the newest items within the desktop and phone safe areas', () => {
  const arrivals = Array.from({ length: 18 }, (_, id) => ({ ...gear, id, at: 6 + id / 60 }));
  for (const touch of [true, false]) {
    const shown = notices(arrivals, 7, touch);
    assert.deepEqual(shown, arrivals.slice(touch ? -4 : -6).reverse());
  }
  assert.equal(motion(0, false).alpha, 0);
  assert.deepEqual(motion(0, true), { alpha: 1, shift: 0, flash: 0 });
  assert.deepEqual(motion(0.6, false), { alpha: 1, shift: 0, flash: 0 });
  assert.equal(motion(4.5, false).alpha, 1);
  assert.equal(motion(4.9, true).alpha, 0);
});

test('the full wrist feed clears the projected map, watch face and safe area through its entire slide', () => {
  for (const screen of [
    REF_SCREEN,
    { width: 936, height: 432, safe: [0, 25, 8, 21] as const },
    { width: 768, height: 540, safe: [9, 24, 8, 11] as const },
    { width: 768, height: 432, safe: [10, 50, 35, 22] as const },
  ]) {
    const edge = edges(screen);
    const [x, y] = unitOrigin(edge);
    const { top, right, scale, width, height } = wristFeedBounds(edge);
    assert.ok(scale > 0 && scale <= 1);
    assert.ok(top > y + projection.bottom);
    assert.ok(top + height * scale <= 432 + edge.b);
    assert.ok(right - width * scale >= x + 480);
    assert.ok(right + (motion(0, false).shift * scale) / 4 <= 768 + edge.r);
  }
});

test('Credits stay above alloy and newer gear, even when every slot is full', () => {
  const alloy: Receipt = { ...gear, kind: 'alloy', id: 23, tier: 0 };
  const burst = Array.from({ length: 23 }, (_, i) => ({ ...gear, id: 40 + i, at: 6 + i / 60 }));
  const snapshot = Object.freeze([first, ...burst]);
  for (const touch of [false, true]) {
    const limit = touch ? 4 : 6;
    assert.deepEqual(notices([alloy, merged, gear], 7, touch), [gear, alloy, merged]);
    assert.deepEqual(notices([first, gear, alloy], 7, touch), [gear, alloy, first]);
    assert.deepEqual(notices(snapshot, 7, touch), [...burst.slice(1 - limit).reverse(), first]);
    assert.deepEqual(notices(snapshot, 9.5, touch), burst.slice(-limit).reverse());
  }
});

test('a fresh credit amount replaces a fading chain without re-entering or adding the old amount', () => {
  const fresh = { ...first, at: 9.1, id: 26, count: 5 };
  const snapshot = [first, gear, fresh];
  for (const touch of [false, true]) {
    assert.deepEqual(notices(snapshot, 9.05, touch), [gear, first]);
    assert.deepEqual(notices(snapshot, 9.1, touch), [gear, fresh]);
    assert.deepEqual(notices(snapshot, 14.1, touch), []);
  }
  assert.deepEqual(motion(0, false, true), { alpha: 1, shift: 0, flash: 1 });
  assert.deepEqual(motion(0, true, true), { alpha: 1, shift: 0, flash: 0 });
  assert.equal(motion(4.9, false, true).alpha, 0);
});

test('Medpatches use the first three colours while other loot retains five grade names', () => {
  const colors = new Set<string>();
  for (const [tier, name] of ['Common', 'Uncommon', 'Rare', 'Legendary', 'Isotope'].entries()) {
    const entry = { ...gear, tier };
    assert.equal(lootTier(tier), name);
    // The band and notches are baked into the three inventory cells.
    assert.ok(lootIcon(entry).includes(`viewBox="${itemCell('medkit', 0) + itemSide * Math.min(2, tier)} 0 48 48"`));
    assert.equal(lootColor(entry), ['#e1e7e4', '#92d69b', '#82c7ff'][Math.min(2, tier)]);
    colors.add(lootColor(entry));
  }
  assert.equal(colors.size, 3);
  assert.equal(lootIcon({ ...gear, tier: 3 }), lootIcon(gear));
  assert.equal(lootIcon({ ...gear, tier: 4 }), lootIcon(gear));
  assert.equal(lootName(first), 'Credits');
  assert.equal(lootName(gear), 'Medpatch');
  assert.equal(lootColor(first), lootColor({ ...first, tier: 4 }));
});

test('relay distances stay clear while receipts stack and return when the HUD fades', () => {
  for (const edge of [
    { l: 0, r: 0, t: 0, b: 0 },
    { l: 22, r: 113, t: 8, b: -5 },
  ]) {
    const rows = [merged, gear];
    const x = 736 + edge.r;
    assert.equal(clearPickups(x, 122, rows, 7, edge, false), 325 + edge.t);
    assert.equal(clearPickups(x, 122, rows, 11, edge, false), 122);
    assert.equal(clearPickups(x, 122, rows, 7, edge, true), 122);
    assert.equal(clearPickups(384, 122, rows, 7, edge, false), 122);
    const above = clearPickups(32 + edge.l, 129, rows, 7, edge, true);
    // On touch the range and chevron share one line under the portrait.
    assert.ok(above + 9 < 117 + edge.t);
    assert.ok(above - 9 > 72 + edge.t);
    assert.equal(clearPickups(x, 122, [], 7, edge, false), 122);
  }
});

test('Medpatch pickups display the grade, name and exact stack amount in both layouts', () => {
  for (const touch of [false, true]) {
    const lines: string[] = [];
    const pen = {
      font: '',
      fillRect() {},
      measureText: (s: string) => ({ width: s.length * 8 }),
      fillText(s: string, _x: number, _y: number, width?: number) {
        if (width !== undefined) assert.ok(this.measureText(s).width <= width);
        lines.push(s + ' ' + this.font);
      },
    };
    pickupLabel(pen as unknown as Ctx, { ...gear, count: 3 }, touch, 0, touch ? 142 : 170, touch ? 26 : 30);
    assert.deepEqual(lines, [
      'RARE 8.5px Space, sans-serif',
      'Medpatch 12.5px Space, sans-serif',
      '+3 12px DM, monospace',
    ]);
  }
});

test('the touch pickup burst clears the whole squad tab and gives way to orders without losing receipts', () => {
  const receipts = [merged, gear, { ...gear, id: 24 }, { ...gear, id: 25 }];
  const before = notices(receipts, 7, true);
  assert.equal(before.length, 4);
  for (const screen of [
    REF_SCREEN,
    { width: 935, height: 432, safe: [0, 52, 23, 52] as const },
    { width: 768, height: 540, safe: [9, 24, 8, 11] as const },
    { width: 768, height: 432, safe: [10, 50, 35, 22] as const },
  ]) {
    const edge = edges(screen);
    for (const count of [1, 2, 3]) {
      const layout = squadLayout(edge, true, count);
      const grid = squadFeedBounds(edge, layout.list, false)!;
      const { top, height, x, width, scale } = grid;
      assert.ok(scale > 0 && scale <= 1);
      assert.ok(top > layout.tab + layout.height);
      assert.ok(top + height * scale <= 239 + edge.b, 'above the left stick');
      assert.ok(x - (motion(0, false).shift * scale) / 4 >= edge.l);
      assert.ok(x + width * scale <= edge.l + 155, 'inside the receipt lane');
      assert.equal(squadFeedBounds(edge, layout.list, true), undefined);
      assert.deepEqual(squadFeedBounds(edge, layout.list, false), grid);
    }
  }
  assert.deepEqual(notices(receipts, 8, true), before);
});
