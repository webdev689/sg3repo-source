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
