import assert from 'node:assert/strict';
import { test } from 'node:test';
import { structure } from '../operations/expeditionGround.ts';
import { planExpedition } from '../operations/expeditionPlan.ts';
import { fieldPlan, fieldView } from './fieldPlan.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { amber } from './watchInk.ts';

test('the Codex keeps real pier footprints and numbers the climb only at close range', () => {
  for (const seed of [1, 2, 3, 5, 6, 7]) {
    const shift = planExpedition(seed, 0);
    const room = shift.rooms.find((r) => r.crossing)!;
    const { pads } = room.crossing!;
    const field = { shift, solids: structure(shift), stands: () => true };
    const outlines: [number, number, number, number, number][] = [];
    const labels: [string, number, number][] = [];
    const ctx = {
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      translate() {},
      rotate() {},
      fillRect() {},
      globalAlpha: 1,
      strokeStyle: '',
      strokeRect(x: number, y: number, w: number, d: number) {
        outlines.push([x, y, w, d, this.strokeStyle === amber ? this.globalAlpha : 0]);
      },
      fillText(label: string, x: number, y: number) {
        labels.push([label, x, y]);
      },
    };
    setFrame({ field, ctx, run: { craters: [], p: room }, screen: REF_SCREEN } as unknown as Frame);
    for (const zoom of [false, true]) {
      labels.length = outlines.length = 0;
      const project = fieldView(room.x, room.z, zoom);
      const { across, down, scale } = project;
      fieldPlan(project);
      const steps = outlines.filter((entry) => entry[4]);
      assert.equal(steps.length, pads.length);
      assert.equal(labels.length, zoom ? pads.length : 0);
      for (const [i, pad] of pads.entries()) {
        const [left, top, w, d, alpha] = steps[i]!;
        assert.equal(w, pad.w * scale);
        assert.equal(d, pad.d * scale);
        assert.equal(left, across(pad.x) - w / 2);
        assert.equal(top, down(pad.z) - d / 2);
        if (i) assert.ok(alpha > steps[i - 1]![4]);
        if (zoom) assert.deepEqual(labels[i], [String(i + 1), across(pad.x), down(pad.z) + 3]);
      }
      if (!zoom) {
        for (const pier of shift.rooms.flatMap((r) => r.cover).filter((c) => c.pier)) {
          const x = across(pier.x - pier.w / 2),
            y = down(pier.z - pier.d / 2);
          assert.ok(
            outlines.some(([u, v, w, d]) => u === x && v === y && w === pier.w * scale && d === pier.d * scale),
          );
        }
      }
    }
  }
});

test('the wrist shows crew orders, their real destinations and the last approach until a rider takes over', () => {
  const labels: string[] = [];
  const ends: number[][] = [];
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo(x: number, y: number) {
      ends.push([x, y]);
    },
    setLineDash() {},
    stroke() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() {},
    arc() {},
    closePath() {},
    fill() {},
    fillText(label: string) {
      labels.push(label);
    },
  };
  const crew = { id: 4, order: 'escort', pad: null as number | null, support: [15, 2] };
  const sentry = { id: 8, t: 1, hp: 0, x: -14, z: -6 };
  const duty = { id: 8, order: 'sentry', to: [-9, -3], bearing: 1 };
  const front = {
    crews: [crew],
    sites: [],
    friends: [sentry],
    duties: [duty],
    ours: 'Crimson',
    approach: { x: 12, z: 6, left: 10 },
  };
  const car = { id: 4, x: -19, z: 1, side: front.ours, yaw: 0, turret: { yaw: 0 }, frame: 'panther', wrecked: null };
  const run = { p: { x: 0, z: 0 }, craters: [], vehicles: [car], front };
  setFrame({ ctx, field: { solids: [] }, run, screen: REF_SCREEN } as unknown as Frame);
  const view = fieldView(0, 0, true);
  fieldPlan(view);
  assert.deepEqual(labels, ['ESCORT', '!']);
  assert.deepEqual(ends[0], [view.across(15), view.down(2)]);
  crew.pad = 0;
  front.approach.left = 0;
  labels.length = ends.length = 0;
  fieldPlan(view);
  assert.equal(labels.length, 0);
  assert.ok(!ends.some(([x, y]) => x === view.across(15) && y === view.down(2)));
  sentry.hp = 1;
  fieldPlan(view);
  assert.ok(labels.includes('SENTRY'));
  assert.ok(ends.some(([x, y]) => x === view.across(-9) && y === view.down(-3)));
});
