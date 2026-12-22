import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edges, REF_SCREEN } from '../scene/screen.ts';
import type { WeaponState } from './guns.ts';
import { drawRepairTool, repairContact, repairIdle, repairMotion, repairable, type RepairView } from './repairTool.ts';

const vehicle = Object.freeze({ category: 'vehicle', mechanical: true, hp: 35, max: 100 });
const idle = repairIdle(0);
const state = { gun: 'Dorset', action: 'idle', aim: 0 };

test('only an authorized hold on damaged mechanical equipment drives the tool', () => {
  for (const target of [
    null,
    { ...vehicle, mechanical: false },
    { ...vehicle, category: 'actor' },
    { ...vehicle, hp: 0 },
    { ...vehicle, hp: 100 },
    { ...vehicle, hp: 101 },
    { ...vehicle, hp: NaN },
    { ...vehicle, max: Infinity },
  ]) {
    assert.equal(repairable(target), false);
    assert.equal(repairMotion(idle, true, target, 1).approved, false);
  }
  for (const category of ['vehicle', 'ordnance']) {
    const target = Object.freeze({ ...vehicle, category });
    assert.ok(repairable(target));
    assert.equal(repairMotion(idle, false, target, 1).spin, 0);
    const start = repairMotion(idle, true, target, 0.349);
    assert.equal(repairContact(start), false);
    const working = repairMotion(start, true, target, 0.001);
    assert.ok(repairContact(working));
    assert.equal(repairContact(repairMotion(working, true, { ...target, hp: 100 }, 0)), false);
    const stop = repairMotion(working, false, target, 0.1);
    assert.equal(repairContact(stop), false);
    assert.ok(stop.spin > working.spin && stop.braced < working.braced && stop.braced > 0);
    const resting = repairMotion(stop, false, target, 0.3);
    assert.equal(resting.braced, 0);
    assert.equal(repairMotion(resting, false, target, 1).spin, resting.spin);
    assert.equal(repairContact(repairMotion(resting, true, target, 0.1)), false);
    assert.equal(target.hp, 35);
  }
});

// Record the transform and atlas samples at the two image draws. No canvas or external art needed on CI.
function draw(view: RepairView, s: WeaponState = state, tone = 2, width = 768, height = 432) {
  const e = edges({ ...REF_SCREEN, width, height });
  const art = { tool: {} as ImageBitmap, grip: {} as ImageBitmap };
  const images: { image: ImageBitmap; rect: number[]; turns: number[]; shifts: number[][]; scales: number[][] }[] = [];
  let pose = { turns: [] as number[], shifts: [] as number[][], scales: [] as number[][] };
  const stack: (typeof pose)[] = [];
  let sparks = 0;
  const ctx = {
    save() {
      stack.push(pose);
      pose = structuredClone(pose);
    },
    restore() {
      pose = stack.pop()!;
    },
    translate(x: number, y: number) {
      pose.shifts.push([x, y]);
    },
    scale(x: number, y: number) {
      pose.scales.push([x, y]);
    },
    rotate(angle: number) {
      pose.turns.push(angle);
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect(_x: number, _y: number, w: number) {
      if (w <= 1.5) sparks++;
    },
    drawImage(image: ImageBitmap, ...rect: number[]) {
      images.push({ image, rect, ...pose });
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  drawRepairTool(ctx, e, s, art, view, tone);
  assert.equal(stack.length, 0);
  if (images.length) {
    assert.equal(images.length, 2);
    assert.equal(images[0]!.image, art.tool);
    assert.equal(images[1]!.image, art.grip);
  }
  return { e, images, sparks };
}

test('the held tool follows the shared weapon and traversal offsets until braced', () => {
  const move = { ...state, action: 'reload', aim: 1, walk: 1, stepPhase: 0.25 };
  const motion = { tick: 0, height: 0, low: false, crouch: 0, ledge: 0, impact: 0, armed: true, charge: 0 };
  assert.deepEqual(draw(idle).images[0]!.shifts[1], [12, 15]);
  assert.deepEqual(draw(idle, move).images[0]!.shifts[1], [16, 16]);
  assert.deepEqual(draw(idle, { ...move, sprint: true }).images[0]!.shifts[1], [17, 33]);
  assert.deepEqual(draw(idle, { ...move, steady: true }).images[0]!.shifts[1], [12, 15]);
  assert.deepEqual(
    draw(idle, { ...state, motion: { ...motion, kind: 'boost', tick: 15 } }).images[0]!.shifts[1],
    [11, 21],
  );
  assert.equal(draw(idle, { ...state, outsideView: true }).images.length, 0);
  for (const kind of ['mantle', 'climb'] as const)
    assert.equal(draw(idle, { ...state, motion: { ...motion, kind } }).images.length, 0);
});

test('R7 keeps all 54 cutter cels on the sight and all seven grips on the housing', () => {
  const braced = repairMotion(idle, true, vehicle, 1);
  const move = { ...state, walk: 1, sprint: true, stepPhase: 0.25 };
  for (const [width, height] of [
    [768, 432],
    [960, 432],
    [768, 576],
    [1024, 432],
  ] as const) {
    for (let i = 0; i < 54; i++) {
      const grade = Math.floor(i / 18),
        tone = i % 7;
      const sample = { ...braced, grade, spin: ((i % 18) + 0.5) / 18 };
      const { images, e, sparks } = draw(sample, move, tone, width, height);
      const tool = images[0]!,
        grip = images[1]!;
      assert.deepEqual(tool.shifts, [
        [384 + e.x, 216 + e.y],
        [0, 0],
      ]);
      assert.deepEqual(tool.scales, [[height / 108, height / 108]]);
      assert.deepEqual(tool.rect.slice(0, 4), [(i % 6) * 160, Math.floor(i / 6) * 152, 160, 152]);
      assert.equal(tool.rect[4]! + tool.rect[6]! / 160, 0);
      assert.equal(tool.rect[5]! + (3 * tool.rect[7]!) / 152, 0);
      assert.deepEqual(grip.turns, [(7 * Math.PI) / 180, 0.115]);
      assert.deepEqual(grip.shifts, [...tool.shifts, [26.25, 44.25]]);
      assert.deepEqual(grip.scales, [...tool.scales, [tool.rect[6]! / 80, tool.rect[7]! / 76], [1.1, 1.1]]);
      assert.deepEqual(grip.rect, [0, 38 * tone, 71, 38, -41, -13, 71, 38]);
      assert.ok(sparks > 0);
    }
  }
  assert.equal(draw(braced, { ...move, steady: true }).sparks, 0);
  assert.equal(draw({ ...braced, approved: false }).sparks, 0);
});
