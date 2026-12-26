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
