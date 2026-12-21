import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buffTiles } from '../arms/weaponBuffs.ts';
import type { Run, Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { fieldStrip } from './gear.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { boostRelay, traversalHud } from './traversal.ts';

function draw(step: Step, fitted: boolean, tired = false, drill = false, bonuses = false, touchMode = false) {
  const batches: string[] = [];
  const labels: string[] = [];
  const boxes: number[][] = [];
  const run = {
    step,
    sites: [],
    aim: 0,
    p: { x: 0, z: 196, hp: 100, stam: 16, tired, motion: { charge: 1, kind: 'jump' } },
    gun: 'Crimson',
    ammo: { Crimson: 14, Gatling: 92 },
    ...(bonuses && { weaponEffects: { weapon: 'Crimson', effects: [{ tag: 'Active', name: 'Momentum' }] } }),
  } as unknown as Run;
  const profile = { boostPack: fitted, drill };
  const edge = edges(REF_SCREEN);
  setFrame({
    run,
    profile,
    touchMode,
    prefs: { steady: false },
    screen: REF_SCREEN,
    g: {
      cache(key: string, body: () => void) {
        batches.push(key);
        body();
      },
      box() {},
      rod() {},
      glow() {},
      project: () => ({ x: 350, y: 200, depth: 6 }),
    },
    ctx: { fillRect: (...r: number[]) => boxes.push(r), fillText: (value: string) => labels.push(value) },
  } as unknown as Frame);
  boostRelay();
  traversalHud();
  const boost = fieldStrip(run, profile, edge, 'keys').cells.some(
    (item) => item.label === 'BOOST' && item.key === 'SPACE',
  );
  return { batches, labels, boxes, boost };
}

test('the west relay marks the boost call until issue and stays out of drills and other rooms', () => {
  const stocked = draw('breach', false);
  assert.deepEqual(stocked.batches, ['booster-relay']);
  assert.deepEqual(stocked.labels, ['BOOST RELAY  9 M']);
  for (const step of ['breach', 'survivors', 'vault'] as const) {
    const issued = draw(step, true);
    assert.deepEqual(issued.batches, []);
    assert.ok(!issued.labels.some((text) => text.includes('BOOST RELAY')));
  }
  for (const trial of [draw('survivors', false), draw('breach', false, false, true)]) {
    assert.deepEqual(trial.batches, []);
    assert.deepEqual(trial.labels, []);
  }
});

test('charge alone does not promise a boost while the pilot is still winded', () => {
  const ready = draw('breach', true);
  const winded = draw('breach', true, true);
  assert.ok(ready.labels.includes('RDY'));
  assert.ok(ready.boost);
  assert.ok(winded.labels.includes('LOW'));
  assert.ok(!winded.boost);
});

test('the charge rail clears all five buff icons and the touch movement stick', () => {
  for (const touch of [false, true]) {
    const { boxes } = draw('pad', true, false, false, true, touch);
    const first = buffTiles(edges(REF_SCREEN), touch, true, 5)[0]!;
    for (const box of boxes) {
      assert.ok(box[1]! + box[3]! < first.y);
      if (touch) assert.ok(box[0]! > 80 + 30);
    }
  }
});
