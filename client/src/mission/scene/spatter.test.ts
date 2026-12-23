import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The scene's art has no part in a speck's flight.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Hostiles={},Keel={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { fragment } = await import('./spatter.ts');

/** How many of a hit's specks in `color` are drawn, with blood effects on or off. */
function drawn(color: string, blood: boolean): number {
  let count = 0;
  const draw = () => count++;
  const g = { cam: { x: 0, y: 1.6, z: 0, yaw: 0 }, box: draw, rod: draw };
  setFrame({
    run: { t: 0.1, step: 'pad', ramps: [], craters: [] },
    prefs: { blood },
    g,
    screen: REF_SCREEN,
  } as unknown as Frame);
  const speck = { x: 0, y: 1.2, z: -6, vx: 0.4, vy: 1, vz: 0.2, born: 0, life: 1, size: 0.03 };
  fragment({ ...speck, color });
  return count;
}

test('with blood effects off no hit throws a speck of blood, and sparks still fly', () => {
  // A soldier's and a creature's hit, and a round on steel (crates/mission/src/casualty.rs, fire.rs).
  for (const blood of ['#922d31', '#e7472b', '#b43827', '#af3440'])
    assert.deepEqual([drawn(blood, true), drawn(blood, false)], [1, 0], blood);
  assert.deepEqual([drawn('#ffd58c', true), drawn('#ffd58c', false)], [1, 1]);
});
