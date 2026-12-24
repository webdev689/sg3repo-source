import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART, type ArtName } from '../../platform/art.ts';
import { edges, REF_SCREEN } from '../scene/screen.ts';
import { fieldArt, heldUtility, selectUtility, utilityArt, type UtilityItem } from './fieldUtility.ts';
import { repairIdle } from './repairTool.ts';
import { lootIcon } from '../../platform/loot.ts';

const actor = { action: 'idle', aim: 0, gun: 'Dorset' };
const patch = { kind: 'medkit', grade: 0, phase: 'idle', ms: 0 } as const;
const still = { action: 'idle', p: 0, linkIn: false, linkOut: false, connected: false } as const;
const carried = { ...still, drawn: true, ready: true };
const crate = { ...patch, kind: 'ammoCrate', grade: 2 } as const;
const tool = { ...repairIdle(1), kind: 'repairTool' } as const;

test('only the selected utility owns the view, including the empty use frame', () => {
  for (const item of [patch, crate, tool]) {
    const slot = { item, stock: 1, held: true };
    assert.equal(heldUtility(slot, actor, 2), item);
    assert.equal(heldUtility({ ...slot, held: false }, actor, 2), undefined);
    assert.equal(heldUtility(slot, { ...actor, orbitalWrist: 1 }, 2), undefined);
    assert.equal(heldUtility(slot, { ...actor, action: 'frag' }, 2), undefined);
    assert.equal(heldUtility(slot, { ...actor, blade: carried }, 2), item, 'in hand, it hides the drawn blade');
    assert.equal(heldUtility(slot, actor, 6), item === patch ? undefined : item);
  }
  const empty = { ...crate, phase: 'empty' } as const;
  assert.equal(heldUtility({ item: empty, held: true, stock: 0 }, actor, 4), empty);
  assert.equal(heldUtility(undefined, actor, 2), undefined);
});

test('grade, hand and inventory use the matching approved sheets across switches', async () => {
  const loaded: ArtName[] = [];
  const art = utilityArt((key) => {
    loaded.push(key);
    return Promise.resolve({ key } as unknown as ImageBitmap);
  });
  const calls: [string, number, number][] = [];
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage(image: { key: string }, x: number, y: number) {
      calls.push([image.key, x, y]);
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  const show = (item: UtilityItem) => {
    art.icon(ctx, item, 0, 0, 32);
    art.draw(ctx, edges(REF_SCREEN), { ...actor, tone: 6 }, item, 6);
  };
  await Promise.all([art.prepare(crate), art.prepare(tool), art.prepare(patch), art.prepare(crate)]);
  assert.equal(loaded.length, 7);
  show(crate);
  show(tool);
  show(patch);
  assert.deepEqual(calls, [
    ['mission/utility/crate-icon', 192, 0],
    ['mission/utility/crate-2', 0, 0],
    ['mission/utility/repair-icon', 96, 0],
    ['mission/utility/tool', 0, 456],
    ['mission/utility/grip', 0, 228],
    ['mission/utility/medpatch-icon', 0, 0],
  ]);
  assert.ok(lootIcon({ kind: 'medkit', tier: 4 }).includes(ART['mission/utility/medpatch-icon'][1]));
  assert.ok(lootIcon({ kind: 'medkit', tier: 4 }).includes('viewBox="192 0 96 96"'));
});

test('a failed picture can be fetched again without duplicating the successful atlas', async () => {
  const requests: ArtName[] = [];
  const art = utilityArt((key) => {
    requests.push(key);
    if (requests.length === 1) return Promise.reject(Error('offline'));
    return Promise.resolve({} as ImageBitmap);
  });
  await assert.rejects(art.prepare(crate), /offline/);
  await art.prepare(crate);
  assert.deepEqual(requests, ['mission/utility/crate-icon', 'mission/utility/crate-2', 'mission/utility/crate-icon']);
});

test('the item in the slot is asked for again after a pause once its pictures failed', async (t) => {
  t.mock.method(console, 'error', () => {});
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let down = true;
  const prepare = t.mock.method(fieldArt, 'prepare', () =>
    down ? Promise.reject(Error('offline')) : Promise.resolve([]),
  );
  /** Ten seconds of frames with the same item in the slot. */
  const play = async () => {
    for (let frame = 0; frame < 600; frame++, now += 1000 / 60) {
      selectUtility({ item: crate, held: true, stock: 1 });
      await Promise.resolve();
    }
  };
  await play();
  assert.equal(prepare.mock.callCount(), 2, 'one request each five seconds, never one a frame');
  down = false;
  await play();
  await play();
  assert.equal(prepare.mock.callCount(), 3, 'nothing more is asked for once they are in');
});
