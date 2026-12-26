import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { C } from '../arms/painter.ts';
import { type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The world loads its atlases in a browser. Only the sight's own canvas is observed below.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Keel={},Raum={},Wreck={},Hostiles={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { ballisticSight } = await import('./calledHud.ts');
const { beltOf } = await import('./rideHud.ts');

test('the Mastiff warns at one fifth of the belt and keeps the last round visible', () => {
  for (const all of [240, 360]) {
    const limit = all / 5;
    assert.equal(beltOf([all, all]).bars, 10);
    assert.equal(beltOf([limit + 1, all]).label, 'BELT');
    assert.deepEqual(beltOf([limit, all]), { label: 'LOW', low: true, tone: C.gold, bars: 2 });
    assert.equal(beltOf([1, all]).bars, 1);
    assert.deepEqual(beltOf([0, all]), { label: 'EMPTY', low: false, tone: C.warn, bars: 0 });
  }
});

test('the sight gives a heat lock priority over low ammo and always reports an empty belt', () => {
  const lines: string[] = [];
  const skip = () => undefined;
  const ctx = {
    save: skip,
    restore: skip,
    fillRect: skip,
    beginPath: skip,
    moveTo: skip,
    lineTo: skip,
    stroke: skip,
    arc: skip,
    fillText: (line: string) => lines.push(line),
  };
  const g = { cam: { x: 0, y: 0, z: 0 }, project: () => ({ x: 384, y: 216, depth: 60 }) };
  setFrame({ ctx, g, run: { p: { yaw: 0, pitch: 0 } }, screen: REF_SCREEN } as unknown as Frame);
  const read = (left: number, locked = false, frame = 'mastiff') => {
    const car = {
      frame,
      turret: { locked, heat: locked ? 1 : 0.25 },
      roam: { arms: frame === 'mastiff' ? 'machine' : 'auto' },
    };
    const seat = { rounds: [left, 240] };
    ballisticSight(...([car, seat] as unknown as Parameters<typeof ballisticSight>));
    return lines.splice(0).filter((line) => line !== '--');
  };
  assert.deepEqual(read(49), []);
  assert.deepEqual(read(48), ['LOW AMMO']);
  assert.deepEqual(read(1, true), ['OVERHEATED']);
  assert.deepEqual(read(0, true), ['NO AMMO']);
  assert.deepEqual(read(48, false, 'meerkat'), []);
});
