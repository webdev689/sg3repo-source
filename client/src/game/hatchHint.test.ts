import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldRun } from './menuState.ts';
import { painted, shellAt } from './shellForTests.ts';

// The field HUD's art is asked for, and makes canvases, as it is read: none of it comes, and nothing is painted here.
const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'data' ? [] : () => pen), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
Object.assign(globalThis, { createImageBitmap: () => undefined, fetch: () => new Promise(() => undefined) });
const { hatchHint } = await import('../mission/scene/calledHud.ts');

test('beside a damaged Panther the pad’s left is offered for the Repair Tool, and for a seat once that is out', () => {
  const car = { id: 1, frame: 'panther', x: 0, z: 0, yaw: 0, full: 100, wrecked: null, roam: {} };
  for (const [left, held, says] of [
    [40, false, 'RB   Gun     D-pad →   Ride     D-pad ←   Repair Tool'],
    [40, true, 'RB   Gun     D-pad ← →   Ride'],
    [100, false, 'RB   Gun     D-pad ← →   Ride'],
  ] as const) {
    const { shell } = shellAt('operation', {
      ...{ hatch: { id: 1, does: 'wheel', gun: true, left: true, right: true }, vehicles: [{ ...car, hp: left }] },
      ...{ tool: true, utility: { held, stock: 1, item: { kind: 'repairTool', grade: 1 } } },
    } as unknown as Partial<FieldRun>);
    [shell.padMode, shell.touchMode] = [true, false];
    painted(shell);
    assert.equal(hatchHint()![0], `Hold A   Drive the Panther     ${says}`);
  }
});

test('a Panther advertises only the available back seat and its actual button', () => {
  const car = { id: 1, frame: 'panther', x: 0, z: 0, yaw: 0, hp: 100, full: 100, wrecked: null, roam: {} };
  for (const [left, right, keys, pad] of [
    [true, false, 'J', 'D-pad ←'],
    [false, true, 'K', 'D-pad →'],
  ] as const) {
    const { shell } = shellAt('operation', {
      hatch: { id: 1, does: 'wheel', left, right },
      vehicles: [car],
    } as unknown as Partial<FieldRun>);
    for (const [keyboard, controller, touch] of [
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ] as const) {
      [shell.padMode, shell.touchMode] = [controller, touch];
      painted(shell);
      assert.equal(hatchHint()![0].split('     ').at(-1), (keyboard ? keys : controller ? pad : 'RIDE') + '   Ride');
    }
  }
});

test('the new optic lesson follows aim, pitch, close cover and the actual ammunition belt', async () => {
  const { sightGuide } = await import('../mission/scene/calledHud.ts');
  const turret = { locked: false, wait: 0 };
  const car = {
    frame: 'meerkat',
    x: 0,
    z: 0,
    roam: { arms: 'cannon' },
    turret,
  } as unknown as Parameters<typeof sightGuide>[0];
  const hint = (extra: object, mode: 'keys' | 'pad' | 'touch', t = 10) =>
    sightGuide(
      car,
      {
        chair: 'wheel',
        boom: [0, 0, 0, 0],
        close: 0,
        target: [0, 0, 100],
        falls: [0, 0, 100],
        ...extra,
      } as unknown as Parameters<typeof sightGuide>[1],
      t,
      mode,
    );
  assert.match(hint({}, 'keys')!, /right click.*pitch scale/);
  assert.match(hint({}, 'pad')!, /^Hold LT/);
  assert.match(hint({}, 'touch')!, /^Hold AIM/);
  assert.match(hint({ close: 1 }, 'keys')!, /five degrees/);
  assert.match(hint({ falls: [0, 0, 50] }, 'keys')!, /Short/);
  assert.match(hint({}, 'pad', 4)!, /RT   Shoot/);
  assert.equal(hint({ rounds: [0, 60] }, 'keys', 4), undefined);
  assert.equal(hint({}, 'keys', 14), undefined);
  turret.wait = 1;
  assert.match(hint({}, 'touch', 4)!, /breech/);
  turret.locked = true;
  assert.match(hint({}, 'keys', 4)!, /cool/);
  assert.equal(hint({ rounds: [0, 60] }, 'keys', 4), undefined);
});
