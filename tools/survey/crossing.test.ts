import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historyOfGround, district, type Impact } from './journal.ts';
import { trimGround } from '../../client/src/mission/render/residency.ts';
import { ridgeScreen } from '../../client/src/mission/operations/ridgeline.ts';
import type { Operation } from '../../client/src/mission/operations/layout.ts';

test('district history isolates the keep and map extent, handles denial and forgets only the restored land', () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) {
      data.set(k, v);
    },
    removeItem(k: string) {
      data.delete(k);
    },
  };
  const book = historyOfGround(store),
    op = { world: 3, seed: 47, shape: 'Fallen city', held: false, extent: 1024 } as const;
  const id = district(op),
    impact: Impact = [9, 7, 6, 0, -1, 0, 'blast'];
  assert.equal(book.save({ district: id, impact }), 'Saved');
  assert.equal(book.read(district({ ...op, held: true })).length, 0);
  assert.equal(book.read(district({ ...op, extent: 1472 })).length, 0);
  const next = historyOfGround(store);
  assert.deepEqual(next.read(id), [impact]);
  next.save({ district: id, impact: null });
  assert.deepEqual(historyOfGround(store).read(id), []);
  assert.equal(
    historyOfGround({
      ...store,
      setItem() {
        throw Error('denied');
      },
    }).save({ district: id, impact }),
    'Session',
  );
});
test('malformed local hits cannot displace a valid entry or reach the field', () => {
  const valid: Impact = [9, 7, 6, 0, -1, 0, 'blast'];
  const hits = [
    ['9', 7, 6, 0, -1, 0, 'shot'],
    [9, 7, 6, 0, null, 0, 'blast'],
    [9, 7, 6, 0, 1, 0, ['ram']],
    [9, 7, 6, 0, 2, 0, 'ram'],
    [5000, 7, 6, 0, -1, 0, 'blast'],
    valid,
  ];
  const book = historyOfGround({
    getItem: () => JSON.stringify(hits),
    setItem: () => assert.fail('read must not write'),
    removeItem: () => assert.fail('read must not erase'),
  });
  assert.deepEqual(book.read('yard'), [valid]);
});
test('an over-budget cache retires the oldest buffers first, including recent ones only under pressure', () => {
  const gone: number[] = [];
  const cache = new Map(
    [5, 2, 1, 3, 4].map((touched) => [
      String(touched),
      {
        touched,
        batch: {
          buffer: {
            size: 100,
            destroy() {
              gone.push(touched);
            },
          },
        },
      },
    ]),
  );
  assert.equal(trimGround(cache, 5, 325), 300);
  assert.deepEqual(gone, [1, 2]);
  assert.equal(trimGround(cache, 5, 225, 300), 200);
  assert.deepEqual(gone, [1, 2, 3]);
  assert.equal(trimGround(cache, 5, 50, 200), 100);
  assert.deepEqual([...cache.keys()], ['5']);
  assert.equal(trimGround(cache, 6, 50, 100), 0);
});
test('mountain culling protects near ground, tall landmarks and open lines of sight', () => {
  const region = { height: (x: number) => (x > 50 ? 140 : 0), radius: 1024 } as unknown as Operation;
  const obscured = ridgeScreen(region),
    eye = { x: 0, y: 5, z: 0, yaw: 0, pitch: 0 };
  assert.equal(obscured(eye, 560, 0, 32, 48), true);
  assert.equal(obscured(eye, -560, 0, 32, 48), false);
  assert.equal(obscured(eye, 120, 0, 32, 48), false);
  assert.equal(obscured(eye, 560, 0, 32, 1100), false);
});

import { present } from './convoyRun.ts';
test('intermediate views turn the short way, without moving the real actor or blending across seats', () => {
  const pose = (x: number, yaw: number, driving: boolean) => {
    const p = { x, y: 2, z: 1, yaw, pitch: 0.06 };
    return {
      cam: p,
      motion: { x, driving },
      state: { driving, p, t: 0, vehicles: [{ ...p, id: 7, steer: x / 10, roll: 0 }] },
    } as unknown as ReturnType<typeof present>;
  };
  const a = pose(1, 3.1, true),
    b = pose(2, -3.1, true);
  const c = present(a, b, 0.5);
  assert.equal(c.cam.x, 1.5);
  assert.equal(c.state.vehicles![0]!.x, 1.5);
  assert.ok(Math.abs(c.cam.yaw - Math.PI) < 1e-8);
  assert.equal(c.motion.x, 2);
  assert.equal(b.cam.x, 2);
  assert.equal(present(pose(0, 1, false), b, 0.35), b);
});
