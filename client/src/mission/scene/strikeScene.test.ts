import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import type { Frame } from './frame.ts';

registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Keel={},Crew={},Hostiles={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { swayed } = await import('./strikeScene.ts');
const { setFrame } = await import('./frame.ts');
const { REF_SCREEN } = await import('./screen.ts');

test('a strike shakes the view of whoever rides a quarter as far as a soldier on foot sees it', () => {
  const beam = { slot: 7, foot: [3, 0, 0] };
  const eye = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };
  const g = { strikes: { view: { eye: [0, 1.6, 0] } } };
  const sway = (ride?: object) => {
    const run = { step: 'field', t: 3.3, p: eye, brought: {}, works: [beam], ride } as unknown as Run;
    setFrame({ run, g, prefs: { shake: 1 }, screen: REF_SCREEN } as unknown as Frame);
    return swayed(eye).yaw;
  };
  assert.ok(Math.abs(sway()) > 1e-4);
  assert.ok(Math.abs(sway({ id: 1, chair: 'back' }) - sway() / 4) < 1e-12);
});
