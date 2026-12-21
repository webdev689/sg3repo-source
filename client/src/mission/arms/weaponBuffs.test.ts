import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buffIcon, type WeaponEffect } from '../../platform/weaponEffects.ts';
import type { Run } from '../run.ts';
import { setFrame, type Frame } from '../scene/frame.ts';
import { edges, REF_SCREEN, screenOf } from '../scene/screen.ts';
import { spot, touchButtons } from '../scene/touch.ts';
import { fieldLayout } from './hud.ts';
import { painter } from './painter.ts';
import { buffTiles, drawBuffs, fieldBuffs } from './weaponBuffs.ts';

const effect: WeaponEffect = { name: 'Cold Blooded', icon: 'frost', value: 'Damage', tag: '×2', ms: 2350, ratio: 0.5 };

test('only live effects of the held gun reach the field, and death clears the readout', () => {
  const run = { gun: 'Dorset', p: { hp: 88 }, dead: 0 } as Run;
  assert.equal(fieldBuffs(run, false), undefined);
  const passive = { ...effect, tag: 'Passive' };
  const ready = { ...effect, tag: 'Ready' };
  run.weaponEffects = { weapon: 'Dorset', effects: [passive, ready] };
  assert.equal(fieldBuffs(run, false), undefined);
  run.weaponEffects = { weapon: 'Dorset', effects: [passive, effect, ready] };
  assert.deepEqual(fieldBuffs(run, true), { effects: [effect], touch: true });
  assert.equal(fieldBuffs({ ...run, gun: 'Gatling' }, true), undefined);
  assert.equal(fieldBuffs({ ...run, gun: null }, false), undefined);
  assert.equal(fieldBuffs({ ...run, dead: 1 }, false), undefined);
  run.p.hp = 0;
  assert.equal(fieldBuffs(run, false), undefined);
});

test('all five icons clear both weapon tiles, the route labels and every touch control inside the safe area', () => {
  const run = { step: 'pad', gun: 'Dorset', p: {}, ammo: { Gatling: 60 } };
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 844, height: 390, ratio: 1 }),
    { ...REF_SCREEN, width: 820, height: 512, safe: [6, 30, 16, 24] as const },
  ]) {
    setFrame({ run, profile: { drill: true }, screen } as unknown as Frame);
    const edge = edges(screen);
    const controls = touchButtons();
    assert.ok(controls.some((button) => button[4] === 'fire'));
    for (const touch of [true, false])
      for (const secondary of [true, false]) {
        const tiles = buffTiles(edge, touch, secondary, 5);
        const layout = fieldLayout(edge);
        assert.equal(tiles.length, 5);
        for (const [i, { x, y, w, h }] of tiles.entries()) {
          assert.ok(x >= layout.x && x + w <= layout.end);
          assert.ok(y > 269 + 34 + edge.b, 'movement stick');
          assert.ok(y + h < layout.foot - (secondary ? 78 : 47));
          for (const other of tiles.slice(0, i)) assert.ok(Math.abs(x - other.x) > w || Math.abs(y - other.y) > h);
          if (!touch) continue;
          for (const control of controls) {
            const [cx, cy] = spot(control);
            const dx = Math.max(0, x - cx, cx - x - w);
            const dy = Math.max(0, y - cy, cy - y - h);
            assert.ok(Math.hypot(dx, dy) > control[3] + 4, control[0]);
          }
        }
      }
  }
});

test('the canvas reuses glyphs, paints the snapshot clock, stack and meter, and leaves an empty frame untouched', (t) => {
  const paths: string[] = [],
    captions: string[] = [];
  const marks: [number, number, number, number, string][] = [];
  const brush = painter({ rect: (...args) => marks.push(args), icon: () => undefined }, { glyphs: {} });
  brush.text = (text) => {
    captions.push(text);
  };
  const strokes: Path2D[] = [];
  const ctx = {
    save() {},
    translate() {},
    scale() {},
    restore() {},
    stroke(glyph: Path2D) {
      strokes.push(glyph);
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  const edge = edges(REF_SCREEN);
  drawBuffs(ctx, brush, edge, false, false, []);
  assert.equal(marks.length + captions.length + strokes.length, 0);
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'Path2D', prior);
    else Reflect.deleteProperty(globalThis, 'Path2D');
  });
  Object.defineProperty(globalThis, 'Path2D', {
    configurable: true,
    value: class {
      constructor(path: string) {
        paths.push(path);
      }
    },
  });
  drawBuffs(ctx, brush, edge, false, false, [effect]);
  assert.deepEqual(marks.at(-1)?.slice(2), [12, 2, buffIcon(effect).color]);
  drawBuffs(ctx, brush, edge, false, false, [{ ...effect, ms: 1200, ratio: 0.25 }]);
  assert.deepEqual(marks.at(-1)?.slice(2), [6, 2, buffIcon(effect).color]);
  assert.deepEqual(captions, ['2', '2.4s', '2', '1.2s']);
  assert.deepEqual(paths, [buffIcon(effect).path]);
  assert.equal(strokes.length, 2);
  assert.equal(strokes[0], strokes[1]);
});
