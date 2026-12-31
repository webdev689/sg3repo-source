import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { C, painter } from '../arms/painter.ts';
import { ordnance, ordnanceIcon, pieceOf } from '../../platform/ordnance.ts';
import { drawOrbitals, orbitalHit, orbitalLayout, orbitalSlots, orbitalStatus, orbitalTab } from './quickOrbitals.ts';

function surface() {
  return {
    step: 'pad' as Run['step'],
    profile: { boostPack: false },
    support: {
      selected: 0,
      available: [false, true, true, true],
      strikes: 2,
      cooldown: [0, 0, 0, 0],
      flight: null,
      crate: null,
      target: null,
      impact: null,
    } as NonNullable<Run['support']>,
  };
}

test('quick calls keep the same slots through cooldown, deployment, empty charges and flight', () => {
  const run = surface();
  assert.deepEqual(orbitalSlots(run), [2, 3, 4]);
  assert.equal(orbitalStatus(run, 3), 'X2');
  run.support.available.fill(false);
  run.support.cooldown[1] = 5.01;
  run.support.strikes = 0;
  assert.equal(orbitalStatus(run, 2), '6S');
  assert.equal(orbitalStatus(run, 3), 'EMPTY');
  run.support.crate = { x: 1, z: -97, near: false };
  assert.equal(orbitalStatus(run, 2), 'DEPLOYED');
  run.support.flight = { x: 1, z: -97, age: 0.2, slot: 4 };
  assert.equal(orbitalStatus(run, 4), 'INBOUND');
  assert.deepEqual(orbitalSlots(run), [2, 3, 4]);
  run.profile.boostPack = true;
  run.support.flight = null;
  assert.deepEqual(orbitalSlots(run), [2, 3]);
  run.step = 'throw';
  assert.deepEqual(orbitalSlots(run), [1]);
  run.step = 'breach';
  assert.deepEqual(orbitalSlots(run), []);
  run.profile.boostPack = false;
  run.support.available[3] = true;
  assert.deepEqual(orbitalSlots(run), [4]);
  run.step = 'orbit';
  assert.deepEqual(orbitalSlots(run), []);
});

test('the tab distinguishes tapping Q from holding a control or casting a ready beacon', () => {
  const pen = painter({ rect() {}, icon() {} }, { glyphs: {} });
  const labels: string[] = [];
  const capture = {
    ...pen,
    text(value: string) {
      labels.push(value);
    },
  };
  const read = (
    ...args: [
      key: string,
      open?: boolean,
      casting?: 'CAST' | 'LET GO' | false,
      mode?: 'toggle' | 'hold',
      input?: 'pad' | 'keys',
    ]
  ) => {
    labels.length = 0;
    orbitalTab(capture, 0, 0, 129, 23, C.teal, 'ORBITALS', ...args);
    return labels[1];
  };
  assert.equal(read('Q'), 'TAP');
  assert.equal(read('Q', true, false, 'toggle'), 'TAP');
  assert.equal(read('Q', true, false, 'hold'), 'HOLD');
  assert.equal(read('↑', false, false, 'toggle', 'pad'), 'HOLD');
  assert.equal(read('↑', false, false, 'toggle', 'keys'), 'TAP');
  assert.equal(read('L', false, false, 'toggle'), 'TAP');
  assert.equal(read('', true), undefined);
  assert.equal(read('Q', false, 'CAST'), 'CAST');
  assert.equal(read('Q', false, 'LET GO'), 'LET GO');
  labels.length = 0;
  orbitalTab(capture, 0, 0, 129, 23, C.teal, 'VESSEL', 'N');
  assert.equal(labels[1], 'HOLD');
});

test('the tab and rows have separate hit areas and respect notches, pause and the pickup feed', () => {
  const run = surface();
  for (const e of [edges(REF_SCREEN), edges({ width: 977, height: 432, safe: [9, 33, 2, 0] })]) {
    for (const touch of [true, false]) {
      const at = (x: number, y: number, open = true) => orbitalHit(run, e, x + e.r, y + e.t, touch, open);
      assert.equal(at(675, 23, false), 'tab');
      assert.equal(at(675, 52, false), null);
      for (let i = 0; i < 3; i++) assert.equal(at(675, 49 + i * (touch ? 32 : 23)), i + 2);
      if (touch) assert.equal(at(733, 79), null);
      else assert.equal(at(675, 114), null);
    }
  }
});

test('the Gatling call draws its entire compact inventory cell inside the selectable row', () => {
  const strip = {} as OffscreenCanvas;
  const copies: number[][] = [];
  const ctx = {
    save() {},
    restore() {},
    fillRect() {},
    drawImage(image: OffscreenCanvas, ...coords: number[]) {
      assert.equal(image, strip);
      assert.equal(this.imageSmoothingEnabled, false);
      copies.push(coords);
    },
    imageSmoothingEnabled: true,
  };
  const edge = edges({ width: 968, height: 432, safe: [8, 31, 0, 12] });
  const run = { ...surface(), dead: 0 };
  const draw = (mode: 'keys' | 'touch' | 'pad', open: boolean) =>
    drawOrbitals(
      ctx as unknown as OffscreenCanvasRenderingContext2D,
      { glyphs: {} },
      run,
      run.profile,
      edge,
      mode,
      open,
      strip,
    );
  for (const mode of ['keys', 'touch', 'pad'] as const) {
    run.step = 'pad';
    draw(mode, true);
    run.step = 'throw';
    run.support.available[0] = true;
    draw(mode, false);
    assert.equal(copies.length, 0);
    const touch = mode === 'touch';
    const { left, top, height, stride } = orbitalLayout(edge, touch, orbitalSlots(run));
    const x = left + (touch ? 7 : 23);
    const y = top + height + 3;
    for (const step of ['throw', 'inbound'] as const) {
      run.step = step;
      draw(mode, true);
      assert.deepEqual(copies.splice(0), [[x, y, 64, 28]]);
      assert.equal(orbitalHit(run, edge, x, y, touch, true), 1);
      assert.equal(orbitalHit(run, edge, x + 63, y + 27, touch, true), 1);
      assert.equal(orbitalHit(run, edge, x, top + height + stride, touch, true), null);
    }
  }
});

test('a supply crate on mission ground can be replaced once its timer ends', () => {
  const run = surface();
  run.support.crate = { x: 0, z: -30, near: false };
  const field = (wait: number) => ({ ...run, brought: [{ id: 'supply', slot: 2, ready: wait === 0, wait }] });
  assert.equal(orbitalStatus(field(150), 2), '2:30');
  assert.equal(orbitalStatus(field(0.1), 2), '1S');
  assert.equal(orbitalStatus(field(0), 2), 'READY');
  run.support.selected = 2;
  assert.equal(orbitalStatus(field(0), 2), 'ARMED');
});

test('intro and field rows share the watch badge, position and live status tint before the weapon sheet loads', () => {
  const edge = edges({ width: 862, height: 432, safe: [8, 17, 3, 0] });
  const intro = { ...surface(), dead: 0 };
  intro.support.available.fill(true);
  const slots = Array.from({ length: ordnance.length + 1 }, (_, i) => i + 1);
  for (const mode of ['keys', 'pad', 'touch'] as const)
    for (const slot of slots)
      for (const ready of [true, false]) {
        const { id, tint } = pieceOf(slot)!;
        // Only the intro has a Kinetic strike. Exercise its supplies and Boost pack in the same call.
        const run = slot === 3 ? intro : { ...intro, brought: [{ id, slot, ready, wait: ready ? 0 : 12 }] };
        intro.support.available.fill(ready);
        const check = (state: typeof run) => {
          const touch = mode === 'touch';
          const set = orbitalSlots(state);
          const { left, top, height, stride } = orbitalLayout(edge, touch, set);
          const x = left + (touch ? 8 : 24);
          const y = top + height + stride * set.indexOf(slot) + 2 + Math.floor((stride - 2) / 2) - 7;
          const expected: unknown[] = [],
            actual: unknown[] = [];
          const pen = painter(
            { rect: (...values) => expected.push(values), icon: () => assert.fail() },
            { glyphs: {} },
          );
          ordnanceIcon(pen, id, x, y, ready ? tint : C.blue);
          const ctx = {
            save() {},
            restore() {},
            fillStyle: '',
            fillRect(left: number, top: number, w: number, h: number) {
              if (left >= x && left + w <= x + 16 && top >= y && top + h <= y + 14)
                actual.push([left, top, w, h, this.fillStyle]);
            },
          };
          drawOrbitals(
            ctx as unknown as OffscreenCanvasRenderingContext2D,
            { glyphs: {} },
            state,
            state.profile,
            edge,
            mode,
            true,
            undefined,
          );
          assert.ok(expected.length > 0, id);
          assert.deepEqual(actual, expected, id);
          for (const [column, row] of [
            [x, y],
            [x + 15, y + 13],
          ] as const)
            assert.equal(orbitalHit(state, edge, column, row, touch, true), slot);
        };
        check(run);
        if (slot === 1) check({ ...intro, step: 'throw' });
        if (slot === 2 || slot === 4) check(intro);
      }
});
