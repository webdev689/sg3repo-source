import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SoldierState } from '../../rules/enemies.ts';
import { FallPack, pose } from './aftermathPack.ts';
import { interrupt } from './aftermathFinish.ts';

test('each reaction begins on impact and permanently holds its last cell in all eight facings', () => {
  const names = [
    'chest',
    'gut',
    'back',
    'neck',
    'head',
    'arm',
    'elbow',
    'leg',
    'knee',
    'cross',
    'blast',
    'gib',
    'reach',
    'crawl',
    'clutch',
    'sky',
  ] as const;
  let offset = 0;
  for (const fall of names) {
    const length =
      fall === 'reach' ? 120 : fall === 'crawl' ? 138 : fall === 'clutch' ? 116 : fall === 'sky' ? 124 : 40;
    for (let dir = 0; dir < 8; dir++) {
      assert.equal(pose({ fall, age: 0 }, dir).index, offset + 8 + dir);
      assert.equal(pose({ fall, age: 3 / 60 }, dir).frame, 2);
      assert.equal(pose({ fall, age: 700 }, dir).index, offset + 8 * (length - 1) + dir);
    }
    offset += length * 8;
  }
  assert.equal(offset, 7824);
});

test('finishing shots freeze the current body but leave flying gear on its original clock', () => {
  const state = { fall: 'reach', finishAt: 1.7, finishZone: 'leg', finishSide: -1 } as const;
  assert.equal(pose({ ...state, age: 1.69 }, 2).elapsed, -1);
  const at = pose({ ...state, age: 1.7 }, 2);
  assert.equal(at.frame, 35);
  assert.equal(at.elapsed, 0);
  const after = pose({ ...state, age: 1.95 }, 2);
  assert.equal(at.index, after.index);
  assert.equal(after.background - at.index, 40);
  assert.equal(pose({ ...state, age: 4.7 }, 5).index, at.index + 3);
  assert.deepEqual(pose({ ...state, age: 4.7 }, 2), pose({ ...state, age: 400 }, 2));
  assert.equal(pose({ ...state, age: 4.7, fall: 'knee' }, 2).elapsed, -1);
});

// A sparse fixture contains poses 1 and 5 of reach, plus the dropped rifle, which
// must not become part of the articulated ragdoll when a round lands on a limb.
function fixture() {
  const cells = 7824;
  const extra = 22 * 4 * 8 * 29 + (3984 + 1) * 4 + 4;
  const first = (480 + 1) * 8;
  const start = 12 + extra;
  const refs = start + 4 * (cells + 1);
  const out = new ArrayBuffer(refs + 8 * 3 + 8);
  new Uint32Array(out, 0, 3).set([0x32524f44, cells, extra]);
  const points = new Uint8Array(out, 12, 22 * 4 * 8 * 29);
  const body = [128, 42, 128, 55, 128, 62, 136, 57, 131, 62, 118, 57, 123, 58, 133, 79, 134, 91, 123, 79, 123, 91];
  points.set(body);
  points.set(
    body.map((n) => n + 4),
    22,
  );
  const footprint = new Uint32Array(out, 12 + points.length, 3985);
  footprint.fill(1, 9);
  const pixel = 128 + 42 * 256;
  new Uint32Array(out, start - 4, 1)[0] = 65536 + pixel;
  const index = new Uint32Array(out, start, cells + 1);
  index.fill(2, first + 1);
  index.fill(3, first + 9);
  new Uint32Array(out, refs).set([65536 + pixel, 0, 65536 + 20122, 1, 65536 + 20122, 1, 0xffee0000, 0xffcccccc]);
  return { pack: new FallPack(out), pixel };
}

test('sparse spans, interpolation, interruption and deterministic replay agree on actor identity', () => {
  const { pack, pixel } = fixture();
  const out = new Uint32Array(32768);
  const e: SoldierState = { fall: 'reach', finishAt: 0, finishSide: 1, finishZone: 'head' };
  const cell = pose({ ...e, age: 0 }, 0);
  interrupt(pack, cell, e, out, true);
  assert.equal(out[pixel], 0xffee0000);
  assert.equal(out[20122], 0xffcccccc);
  const moved = pose({ ...e, age: 0.05 }, 0);
  out.fill(0);
  interrupt(pack, moved, e, out, true);
  assert.equal(out[pixel], 0);
  assert.equal(out[20122], 0xffcccccc);
  const again = new Uint32Array(32768);
  interrupt(pack, moved, e, again, true);
  assert.deepEqual(out, again);
  const next = pose({ fall: 'reach', age: 0.1 }, 0);
  assert.deepEqual(pack.anchors(next)[0], { x: 130, y: 44 });
  assert.throws(() => new FallPack(new ArrayBuffer(12)), /Deaths v2/);
});

test('with blood effects off a finishing shot drops the body whole', () => {
  const { pack, pixel } = fixture();
  const at = (finishZone: 'head' | 'blast', blood: boolean) => {
    const e: SoldierState = { fall: 'reach', finishAt: 0, finishSide: 1, finishZone };
    const out = new Uint32Array(32768);
    interrupt(pack, pose({ ...e, age: 1.4 }, 0), e, out, blood);
    return out.indexOf(0xffee0000);
  };
  // The fixture's one body pixel is the head. Attached, it comes down on the same trunk whatever the shot.
  assert.equal(at('head', false), at('blast', false));
  assert.notEqual(at('head', true), at('head', false));
  assert.notEqual(at('blast', true), at('blast', false));
  assert.notEqual(at('head', false), pixel);
});

test('a follow-up between exposures keeps the released rifle in sync with the original throw', () => {
  for (const phase of [1, 2]) {
    const finishAt = (6 + phase) / 60;
    const actor = { fall: 'crawl', finishAt, finishSide: 1, finishZone: 'arm' } as const;
    const stopped = pose({ ...actor, age: finishAt }, 3);
    for (let step = 9; step < 78; step++) {
      const age = step / 60;
      const live = pose({ fall: actor.fall, age }, 3);
      const split = pose({ ...actor, age }, 3);
      assert.equal(split.index, stopped.index);
      assert.equal(split.background, live.index);
      if (step === 9) assert.equal(split.elapsed, 0);
    }
  }
});
