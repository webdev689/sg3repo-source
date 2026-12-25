import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Sides } from '../../../shared/war/cause.ts';

const kept: (Pick<Sides, 'ours' | 'theirs'> | null)[] = [];
Object.assign(globalThis, {
  keepArmies: (sides?: Sides) => void kept.push(sides ? { ours: sides.ours, theirs: sides.theirs } : null),
});
registerHooks({
  resolve: (specifier, context, next) =>
    specifier.endsWith('/hostiles/armies.ts')
      ? { url: 'data:text/javascript,export const keepArmies=globalThis.keepArmies', shortCircuit: true }
      : next(specifier, context),
});
const { flight, OPTIONS } = await import('./deploymentForTests.ts');
const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

test('landing keeps the soldiers of the two sides of a fight for posts, and of no others on any other mission', () => {
  flight(MODULE, '?operation=conquest&at=calyx/battle-reef&level=2').mission.land(OPTIONS);
  flight(MODULE, '?operation=hold&seed=7031').mission.land(OPTIONS);
  assert.deepEqual(kept, [{ ours: 'Dorset', theirs: 'Saturnian' }, null]);
});
