import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The arms and the dust are art, which stand in here.
const stubs: Record<string, string> = {
  './elsewhere.ts': 'export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
  './fragFx.ts': 'export const fragCloud=()=>{},fragBurstFX=()=>{},fragImpactFX=()=>{}',
};
registerHooks({
  resolve: (specifier, context, next) =>
    stubs[specifier]
      ? { url: 'data:text/javascript,' + stubs[specifier], shortCircuit: true }
      : next(specifier, context),
});
const { fieldDrop } = await import('./support.ts');

test('a supply crate is built once it has come to rest, and again only where the ground under it changes', () => {
  const kept = new Map<string, string>();
  let boxes = 0,
    glows = 0,
    slope = 0;
  const g = {
    ...{ rod() {}, light() {}, sprite() {}, box: () => boxes++, glow: () => glows++ },
    cache(key: string, draw: () => void, revision = '') {
      if (kept.get(key) === revision) return;
      kept.set(key, revision);
      draw();
    },
  } as unknown as G;
  const field = { height: (x: number) => 2 + slope * x, solids: [], stands: () => true };
  /** What one frame draws, `age` seconds after the crate landed at (3, 4). */
  const frame = (age: number, craters: object[] = []) => {
    boxes = glows = 0;
    const support = {
      selected: 0,
      flight: null,
      target: null,
      crate: { x: 3, z: 4 },
      impact: { slot: 2, x: 3, z: 4, age },
    };
    setFrame({
      run: { t: 9, step: 'operation', p: { x: 0, z: 0 }, support, craters, ramps: [] },
      ...{ field, g, prefs: { steady: false }, screen: REF_SCREEN },
    } as unknown as Frame);
    fieldDrop();
    assert.ok(glows > 0, 'its light pulses on');
    return boxes;
  };
  const whole = frame(0.1);
  assert.ok(whole > 0);
  assert.equal(frame(0.1), whole, 'it is drawn anew as it bounces');
  assert.equal(frame(1), whole);
  assert.equal(frame(1.1), 0);
  assert.equal(frame(1.2, [{ x: 3, z: 4, radius: 2, depth: 0.5 }]), whole, 'a pit was dug under it');
  slope = 0.1;
  assert.equal(frame(1.3), whole, 'the next mission has other ground there');
  assert.equal(frame(1.4), 0);
});
