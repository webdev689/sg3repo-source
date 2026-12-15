import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeOf, standingAt } from '../rules/walker.ts';
import { HELD_TICKS, SnapshotKeeper } from './snapshots.ts';
import type { Snapshot } from './wire.ts';

/** A snapshot at `tick` built on `base`, with each player's body standing at x = their number times `x`. */
function snapshot(tick: number, base: number, players: number[], gone: number[] = [], x = 1): Snapshot {
  const bodies = new Map(players.map((player) => [player, standingAt(player * x, 0, 0, 0)]));
  return {
    kind: 'snapshot',
    tick,
    base,
    acknowledged: 0,
    bodies,
    gone,
    dressed: new Map(),
    crafts: new Map(),
    craftChanges: new Map(),
    world: null,
    changes: null,
  };
}

const acrossOf = (keeper: SnapshotKeeper) =>
  [...(keeper.newest?.bodies ?? [])].map(([player, body]) => [player, placeOf(body).x] as const);

test('a snapshot is laid over the one it names, and the players gone since are taken out', () => {
  const keeper = new SnapshotKeeper();
  keeper.take(snapshot(2, 0, [1, 2, 3]));
  keeper.take(snapshot(4, 2, [2], [3], 10));
  assert.equal(keeper.newest?.tick, 4);
  assert.deepEqual(acrossOf(keeper), [
    [1, 1],
    [2, 20],
  ]);
});

test('a snapshot older than the newest, or built on one not held, is passed over; a lost one costs nothing', () => {
  const keeper = new SnapshotKeeper();
  keeper.take(snapshot(2, 0, [1]));
  assert.equal(keeper.take(snapshot(2, 0, [1], [], 5)), null);
  assert.equal(keeper.take(snapshot(6, 4, [1], [], 5)), null, 'built on a snapshot that was lost');
  assert.notEqual(keeper.take(snapshot(8, 2, [1], [], 7)), null, 'the next is built on one the page holds');
  assert.deepEqual(acrossOf(keeper), [[1, 7]]);
});

test('two seconds of snapshots are held to build on, and no more', () => {
  const keeper = new SnapshotKeeper();
  for (let tick = 2; tick <= 400; tick += 2) keeper.take(snapshot(tick, tick - 2, [1]));
  assert.equal(keeper.held[0]?.tick, 400 - HELD_TICKS);
  assert.notEqual(keeper.take(snapshot(402, 400 - HELD_TICKS, [1])), null);
});
