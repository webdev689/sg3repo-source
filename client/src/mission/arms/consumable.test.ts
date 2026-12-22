import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition } from '../../platform/portrait/portraitMood.ts';
import { edges, REF_SCREEN } from '../scene/screen.ts';
import { drawConsumable, fieldOffset, type Consumable } from './consumable.ts';
import { gait } from './firearmMotion.ts';
import type { WeaponState } from './guns.ts';
import { grip } from './traversal.ts';
import { drawUtilityEffect, type UtilityConfirmation } from './utilityEffects.ts';

const state: WeaponState = { gun: 'Gatling', aim: 1, action: 'reload', tone: 3 };
const motion = (kind: NonNullable<WeaponState['motion']>['kind']) => ({
  kind,
  tick: 9,
  height: 1,
  low: false,
  crouch: 0,
  ledge: 0,
  impact: 0,
  armed: true,
  charge: 0,
});
const edge = edges(REF_SCREEN);
const sheet = {} as ImageBitmap;
const patch: Consumable = { kind: 'medkit', ms: 0, phase: 'idle' };

function draw(carry: Consumable, actor = state, view = edge) {
  let result: number[] | undefined;
  const ctx = {
    save() {},
    restore() {},
    drawImage(source: ImageBitmap, ...args: number[]) {
      assert.equal(source, sheet);
      result = args;
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  assert.equal(drawConsumable(ctx, sheet, carry, actor, view), !!result);
  return result;
}

test('both sheets follow C2 exposures and disappear at 500 ms, independent of texture density', () => {
  const cases = [
    ['idle', 0, 0],
    ['use', 0, 1],
    ['use', 79, 1],
    ['use', 80, 2],
    ['use', 179, 2],
    ['use', 180, 3],
    ['use', 260, 4],
    ['use', 340, 5],
    ['use', 420, 6],
    ['use', 499, 6],
    ['use', 500, 7],
    ['empty', 579, 7],
    ['enter', 79, 7],
    ['enter', 80, 8],
    ['enter', 160, 9],
    ['enter', 240, 10],
    ['enter', 320, 11],
    ['enter', 419, 11],
    ['enter', 420, 12],
  ] as const;
  for (const kind of ['medkit', 'ammoCrate'] as const) {
    const scale = kind === 'ammoCrate' ? 2 : 1;
    const w = scale * 192;
    const h = scale * 112;
    for (const [phase, ms, id] of cases) {
      const args = draw({ kind, phase, ms });
      if (id === 7) assert.equal(args, undefined);
      else assert.deepEqual(args, [(id % 4) * w, Math.floor(id / 4) * h, w, h, 0, 0, 768, 448]);
    }
  }
});

test('shared movement ignores a stowed gun and keeps the item at the foot and center of each landscape', () => {
  for (const kind of ['ground', 'slide', 'jump', 'fall', 'boost'] as const) {
    for (const sprint of [false, true]) {
      const moved = { ...state, walk: 1, stepPhase: 0.26, sprint, motion: motion(kind) };
      const neutral = { ...moved, gun: null, action: 'idle', aim: 0 };
      const [x, y] = gait(neutral),
        [tx, ty] = grip(neutral);
      assert.deepEqual(fieldOffset(moved), [x + tx, y + ty]);
      assert.deepEqual(fieldOffset({ ...moved, steady: true }), [0, 0]);
      for (const [width, height] of [
        [960, 432],
        [768, 576],
        [768, 432],
        [1040, 432],
      ] as const) {
        const view = edges({ ...REF_SCREEN, width, height });
        assert.deepEqual(draw(patch, moved, view)?.slice(-4), [
          (width - 768) / 2 + (x + tx) * 4,
          height - 432 + (y + ty) * 4,
          768,
          448,
        ]);
      }
    }
  }
});

test('both items hide during climbing and outside view, only Medpatch rejects the steel hand', () => {
  for (const kind of ['medkit', 'ammoCrate'] as const) {
    for (const blocked of [{ outsideView: true }, { motion: motion('climb') }, { motion: motion('mantle') }])
      assert.equal(draw({ ...patch, kind }, { ...state, ...blocked }), undefined);
    for (const tone of ['Bionic', 6])
      assert.equal(!!draw({ ...patch, kind }, { ...state, tone }), kind === 'ammoCrate');
  }
});

const actor: Condition = { p: { hp: 50 }, t: 1.22, repair: 1, amount: 25, hurt: 0, dead: 0, aim: 0 };
function effect(source: UtilityConfirmation | null, run = actor, prefs = {}) {
  const marks: number[] = [];
  const stack: number[] = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    globalAlpha: 1,
    save() {
      stack.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = stack.pop()!;
    },
    scale() {},
    createRadialGradient: () => gradient,
    fillRect() {
      marks.push(this.globalAlpha);
    },
  };
  const painted = drawUtilityEffect(ctx as unknown as OffscreenCanvasRenderingContext2D, edge, run, source, prefs);
  assert.equal(stack.length, 0);
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(painted, marks.length > 0);
  return marks;
}

test('only a matching, successful Medpatch grant produces relief and recent damage cancels it', () => {
  const grant = { kind: 'medkit', at: 1 } as const;
  assert.deepEqual(effect(null), []);
  assert.deepEqual(effect({ ...grant, at: 0.99 }), []);
  for (const change of [{ amount: 0 }, { hurt: 0.9 }, { incoming: [{ born: 1.1, loss: 3, bearing: 0 }] }, { t: 1.63 }])
    assert.deepEqual(effect(grant, { ...actor, ...change }), []);
  assert.ok(effect(grant).length > 1);
});

test('the crate pulse follows its own grant and both films honour accessibility and actor state', () => {
  for (const kind of ['ammoCrate', 'medkit'] as const) {
    const grant = { kind, at: 1 };
    const full = effect(grant);
    const still = effect(grant, actor, { steady: true });
    assert.ok(full.length > 1);
    assert.equal(still.length, 1);
    assert.ok(still[0]! < full[0]!);
    assert.deepEqual(effect(grant, actor, { damageFlash: 0 }), []);
    assert.deepEqual(effect(grant, actor, { outsideView: true }), []);
    for (const change of [{ dead: 1 }, { t: 0.9 }, { t: 1.7 }])
      assert.deepEqual(effect(grant, { ...actor, ...change }), []);
  }
  assert.ok(effect({ kind: 'ammoCrate', at: 1 }, { ...actor, repair: 0, amount: 0, t: 1.65 }).length > 0);
});
