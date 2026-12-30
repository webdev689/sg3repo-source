import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeInk, itemCell, itemSide } from '../platform/loot.ts';
import { drawItem } from './itemArt.ts';

test('an item is drawn from its own cell once the sheet is in, which is asked for again after a failure', async (t) => {
  let now = 0;
  let down = true;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  const asked = t.mock.method(globalThis, 'fetch', () =>
    down ? Promise.reject(Error('offline')) : Promise.resolve(new Response(new Blob())),
  );
  globalThis.createImageBitmap ??= () => Promise.reject(Error('no pictures here'));
  t.mock.method(globalThis, 'createImageBitmap', () => Promise.resolve({ height: itemSide } as ImageBitmap));
  // The second try that follows a failure comes at once.
  t.mock.method(
    globalThis,
    'setTimeout',
    (then: () => void, wait: number) => void (wait === 2000 && setImmediate(then)),
  );
  const cells: number[] = [];
  const ctx = {
    drawImage: (...at: number[]) => void cells.push(at[1]!),
  } as unknown as OffscreenCanvasRenderingContext2D;
  /** A second of frames that each want the picture. */
  const play = async () => {
    for (let frame = 0; frame < 60; frame++, now += 1000 / 60) {
      drawItem(ctx, 'repair', 4, 0, 0, 32);
      await new Promise(setImmediate);
    }
  };
  await play();
  assert.equal(asked.mock.callCount(), 2, 'asked for twice, and not each frame');
  assert.deepEqual(cells, []);
  down = false;
  now += 5000;
  await play();
  assert.equal(asked.mock.callCount(), 3);
  assert.deepEqual([...new Set(cells)], [itemCell('repair', 2)]);
  for (const tier of [0, 1, 2]) {
    const marks: string[] = [];
    const pen = {
      ...ctx,
      fillStyle: '#112233',
      fillRect() {
        marks.push(this.fillStyle);
      },
    };
    drawItem(pen, 'frag', tier, 0, 0, 32);
    assert.deepEqual(marks, Array(tier + 1).fill(gradeInk[tier]));
    assert.equal(pen.fillStyle, '#112233');
    assert.equal(cells.at(-1), itemCell('frag', 0));
  }
});

test('each item and grade has a cell of its own on the sheet', () => {
  const plain = (['credits', 'alloy', 'shards', 'frag', 'weapon'] as const).map((kind) => itemCell(kind, 2));
  const graded = (['medkit', 'ammo', 'repair'] as const).flatMap((kind) =>
    [0, 1, 2].map((tier) => itemCell(kind, tier)),
  );
  assert.deepEqual(
    [...plain, ...graded],
    Array.from({ length: 14 }, (_, cell) => cell * itemSide),
  );
});
