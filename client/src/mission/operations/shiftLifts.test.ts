import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { deck, planExpedition } from './expeditionPlan.ts';
import { amber } from './shiftKit.ts';
import { liftBay } from './shiftLifts.ts';
import { casing, grip } from './shiftTreads.ts';

const gradient = () => ({ addColorStop() {} });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    fillRect() {},
    drawImage() {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  });
} as unknown as typeof OffscreenCanvas;

test('each marked landing carries four grip strips and points to the next real jump', () => {
  const grips = new Set([grip(false), grip(true)]);
  const drawers = new Set([casing(true, false), casing(true, true)]);
  const guards = new Set([casing(false, false), casing(false, true)]);
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 19, 38, 61, 72]) {
    const plan = planExpedition(seed, 1);
    const room = plan.rooms.find((r) => r.crossing)!;
    const { pads } = room.crossing!;
    const strips = pads.map(() => 0);
    const arrows = pads.map(() => 0);
    let faces = 0;
    const shot: Pick<G, 'tri' | 'quad' | 'box' | 'rod' | 'tile'> = {
      tri() {},
      quad() {},
      box(_x, _y, _z, w, h, d) {
        assert.ok(w > 0 && h > 0 && d > 0);
      },
      rod(a, b, r, colour) {
        if (colour !== amber || r !== 0.062 || a[1] < deck + 0.1) return;
        const i = pads.findIndex((pad) => Math.abs(a[1] - deck - pad.h) < 0.05);
        const pad = pads[i]!,
          next = pads[i + 1]!;
        assert.ok(next);
        assert.ok((b[0] - a[0]) * (next.x - pad.x) + (b[2] - a[2]) * (next.z - pad.z) > 0);
        arrows[i] = arrows[i]! + 1;
      },
      tile(c, nw, ne, se, sw) {
        if (drawers.has(c) || guards.has(c)) {
          assert.equal(drawers.has(c), plan.site === 'derelict');
          assert.equal(guards.has(c), plan.site === 'wreck');
          faces++;
        }
        if (!grips.has(c)) return;
        const i = pads.findIndex((pad) => Math.abs(nw[1] - deck - pad.h) < 0.04);
        const pad = pads[i]!;
        for (const [x, , z] of [nw, ne, se, sw]) {
          assert.ok(Math.abs(x - pad.x) <= pad.w / 2 && Math.abs(z - pad.z) <= pad.d / 2);
        }
        strips[i] = strips[i]! + 1;
      },
    };
    liftBay(shot as G, room, plan);
    assert.ok(strips.every((n) => n === 4));
    assert.ok(arrows.every((n, i) => n === (i === pads.length - 1 ? 0 : 4)));
    assert.equal(faces > 0, plan.site !== 'cave');
  }
});
