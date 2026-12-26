import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Forces } from './missionPlan.ts';

const kept: (Forces | null)[] = [];
Object.assign(globalThis, {
  keepArmies: (sides?: Forces) => void kept.push(sides ?? null),
});
registerHooks({
  resolve: (specifier, context, next) =>
    specifier.endsWith('/hostiles/armies.ts')
      ? { url: 'data:text/javascript,export const keepArmies=globalThis.keepArmies', shortCircuit: true }
      : next(specifier, context),
});
const { flight, OPTIONS } = await import('./deploymentForTests.ts');
const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

test('landing keeps both armies for posts and the local garrison for the Lattice', () => {
  flight(MODULE, '?operation=conquest&at=calyx/battle-reef&level=2').mission.land(OPTIONS);
  flight(MODULE, '?operation=hold&seed=7031').mission.land(OPTIONS);
  assert.deepEqual(kept, [
    { ours: 'Dorset', theirs: 'Saturnian', attacks: true, garrison: null },
    { ours: 'Dorset', region: 'contested' },
  ]);
});
