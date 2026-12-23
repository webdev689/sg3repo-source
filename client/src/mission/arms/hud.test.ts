import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edges, REF_SCREEN } from '../scene/screen.ts';
import { fieldLayout, fieldVitals, gearPosition, gearRow, hub, reticle, type HudState, type Layout } from './hud.ts';
import { painter } from './painter.ts';

const slot = { name: 'SENTRY', type: 'rifle', ammo: 'magazine', icon: 12, rounds: 24, max: 24, reserve: 24 };
const state = {
  hp: 100,
  maxHp: 100,
  stamina: 95,
  maxStamina: 100,
  lagHp: 100,
  slots: [slot, { ...slot, icon: 16 }],
  slot: 0,
  swap: null,
  reload: null,
  hurt: 0,
} as HudState;
const screens = [
  REF_SCREEN,
  { width: 936, height: 432, safe: [0, 25, 8, 21] as const },
  { width: 768, height: 540, safe: [9, 24, 8, 11] as const },
];
test('stowed and active guns share the left inset, gear stacks alongside and the reticle stays centered', () => {
  for (const screen of screens) {
    const e = edges(screen),
      l = fieldLayout(e);
    const icons: number[][] = [];
    const p = painter(
      {
        rect() {},
        icon(i, x, y) {
          icons.push([i, x, y]);
        },
      },
      { glyphs: {} },
    );
    hub(p, l, state);
    assert.deepEqual(icons, [
      [16, l.x + 21, l.foot - 78],
      [12, l.x + 4, l.foot - 36],
    ]);
    assert.equal(l.end, l.x + gearRow.gunWidth);
    assert.equal(l.foot, gearRow.foot + e.b);
    assert.deepEqual(gearPosition(e, false), { x: l.end + gearRow.gap, y: l.foot - 78 });
    assert.deepEqual(gearPosition(e, true), { x: l.end + gearRow.gap, y: l.foot - 37 });
    assert.deepEqual([l.cx, l.cy], [384 + e.x, 216 + e.y]);
    assert.ok(l.foot - 76 > 299 + e.b);
  }
});
test('a long callsign yields to the critical warning and the field portrait stays above the rails of the loadout', () => {
  for (const screen of screens) {
    const e = edges(screen),
      l = fieldLayout(e);
    const pts: number[][] = [],
      words: string[] = [];
    const p = painter(
      {
        rect(x, y, w, h) {
          pts.push([x, y, w, h]);
        },
        icon() {},
      },
      { glyphs: {} },
    );
    const pilot = {
      portrait: {} as OffscreenCanvas,
      callsign: 'LONG_CALLSIGN_0123',
      soldierRank: 3 as const,
      mode: 'keys' as const,
    };
    const ctx = {
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      clip() {},
      fillText(label: string, x: number, y: number, w: number) {
        assert.equal(label, pilot.callsign);
        assert.ok(x + w < l.x + 59 + l.vitals - 54);
        assert.ok(y < e.t + 29);
      },
      drawImage(face: OffscreenCanvas, x: number, y: number) {
        assert.equal(face, pilot.portrait);
        assert.deepEqual([x, y], [15 + e.l, 14 + e.t]);
      },
    } as unknown as OffscreenCanvasRenderingContext2D;
    fieldVitals(
      ctx,
      {
        ...p,
        text(label) {
          words.push(label);
        },
      },
      l,
      { ...state, hp: 20, lagHp: 48, hurt: 0.5 },
      pilot,
    );
    assert.ok(words.includes('CRITICAL') && words.includes('20') && words.includes('95'));
    for (const [x, y, w, h] of pts) {
      assert.ok(x! >= 13 + e.l && x! + w! <= 223 + e.l);
      assert.ok(y! >= 12 + e.t && y! + h! <= 72 + e.t);
    }
  }
});

test('aiming leaves the gun’s own sights alone, and only the shotgun and the Gatling keep a reticle', () => {
  for (const type of ['rifle', 'lmg', 'sniper', 'shotgun', 'handgun', 'gatling']) {
    const marks: string[] = [];
    const brush = painter(
      { rect: (_x, _y, _w, _h, color) => marks.push(String(color)), icon: () => undefined },
      { glyphs: {} },
    );
    const layout = { cx: 512, cy: 240 } as Layout;
    const aimed = { slots: [{ type }], slot: 0, aim: true, speed: 0, spin: 0, bloom: 0, reload: null, swap: null };
    reticle(brush, layout, aimed as unknown as HudState);
    assert.equal(marks.length > 0, type === 'shotgun' || type === 'gatling', type);
    marks.length = 0;
    reticle(brush, layout, { ...aimed, dead: true } as unknown as HudState);
    assert.equal(marks.length, 0);
  }
});

test('the blade hides gun commands without dropping the weapon name, charge or rounds', () => {
  const kit = { ...slot, name: 'CARMINE', ammo: 'heat', type: 'handgun', rounds: 7, heat: 0.3, reserve: 111 };
  for (const mode of ['keys', 'pad', 'touch'] as const) {
    const labels: string[] = [];
    const pen = painter({ rect: () => undefined, icon: () => undefined }, { glyphs: {} });
    pen.text = (name: string) => {
      labels.push(name);
    };
    const field = fieldLayout(edges(REF_SCREEN), mode);
    const armed = { ...state, slots: [kit, slot] };
    hub(pen, field, armed);
    for (const key of mode === 'keys' ? ['R', 'X'] : mode === 'pad' ? ['X', 'Y'] : []) assert.ok(labels.includes(key));
    labels.length = 0;
    hub(pen, field, { ...armed, stowed: true });
    assert.deepEqual(labels, ['SENTRY', '24', 'CARMINE', '07', '111', '/', 'STOWED']);
  }
});
