import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The hostiles, the arms and the wreck are art the door has no part in.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { aperture } = await import('./stage.ts');

test('the vault door is built once while it stands shut or open, and drawn anew as it moves', () => {
  const kept = new Map<string, string>();
  const drawn: Record<string, number> = {};
  const count = (name: string) => () => (drawn[name] = (drawn[name] ?? 0) + 1);
  const g = {
    box: count('box'),
    glow: count('glow'),
    cache(key: string, draw: () => void, revision = '') {
      if (kept.get(key) === revision) return;
      kept.set(key, revision);
      draw();
    },
  } as unknown as G;
  const frame = (door: number) => {
    for (const name in drawn) delete drawn[name];
    setFrame({ run: { step: 'vault', door }, g, screen: REF_SCREEN } as unknown as Frame);
    aperture();
    return { ...drawn };
  };
  frame(0);
  assert.deepEqual(frame(0), { glow: 2 });
  assert.deepEqual(frame(0.5), { box: 128, glow: 30 });
  assert.deepEqual(frame(0.5), { box: 128, glow: 30 });
  assert.deepEqual(frame(1), { box: 128, glow: 8 });
  assert.deepEqual(frame(1), { glow: 8 });
});

test('the collar shows the sealed direction, marks the drop lane and opens for the carried Gatling', () => {
  const sample = (step: string) => {
    const boxes: number[][] = [];
    const g = {
      box(x: number, y: number, z: number, w: number) {
        boxes.push([x, y, z, w]);
      },
      glow() {},
      cache(_key: string, draw: () => void) {
        draw();
      },
    } as unknown as G;
    setFrame({ run: { step, door: 0 }, g, screen: REF_SCREEN } as unknown as Frame);
    aperture();
    return boxes;
  };
  for (const step of ['survivors', 'throw', 'inbound', 'heavy', 'vault']) {
    const boxes = sample(step);
    assert.equal(boxes.filter(([, , z, w]) => z === -53.2 && w === 6.2).length, step === 'vault' ? 0 : 6);
    assert.equal(boxes.filter(([, , z]) => z === -47.25).length, 2);
    assert.ok(boxes.every(([, y, z]) => z !== -47.25 || y! < 0.02));
  }
  for (const step of ['awaken', 'boss', 'exit']) assert.ok(sample(step).some(([, , z]) => z === -51.7));
});
