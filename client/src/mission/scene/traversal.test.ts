import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { packRack, traversalHud } from './traversal.ts';

function draw(step: Step, fitted: boolean, tired = false, drill = false) {
  const batches: string[] = [];
  const labels: string[] = [];
  setFrame({
    run: {
      step,
      sites: [],
      aim: 0,
      p: { x: 0, z: 196, stam: 16, tired, motion: { charge: 1, kind: 'jump' } },
    },
    profile: { boostPack: fitted, drill },
    screen: REF_SCREEN,
    g: {
      cache(key: string, body: () => void) {
        batches.push(key);
        body();
      },
      box() {},
      rod() {},
      project: () => ({ x: 350, y: 200, depth: 6 }),
    },
    ctx: { fillRect() {}, fillText: (value: string) => labels.push(value) },
  } as unknown as Frame);
  packRack();
  traversalHud();
  return { batches, labels };
}

test('the west rack remains bolted down after issue and on a return through the breaker bay', () => {
  const stocked = draw('breach', false);
  assert.deepEqual(stocked.batches, ['booster-rack', 'booster-ordnance']);
  assert.deepEqual(stocked.labels, ['ORDNANCE RACK', 'BOOST PACK  6 M']);
  for (const step of ['breach', 'survivors', 'vault'] as const) {
    const issued = draw(step, true);
    assert.deepEqual(issued.batches, ['booster-rack']);
    assert.ok(!issued.labels.includes('ORDNANCE RACK'));
  }
  assert.deepEqual(draw('survivors', false), { batches: ['booster-rack'], labels: [] });
  assert.deepEqual(draw('breach', false, false, true), { batches: [], labels: [] });
});

test('charge alone does not promise a boost while the pilot is still winded', () => {
  const ready = draw('breach', true);
  const winded = draw('breach', true, true);
  assert.ok(ready.labels.includes('RDY'));
  assert.ok(ready.labels.some((text) => text.includes('[SPACE]')));
  assert.ok(winded.labels.includes('LOW'));
  assert.ok(!winded.labels.some((text) => text.includes('[SPACE]')));
});
