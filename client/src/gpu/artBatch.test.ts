import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artBatch } from './artBatch.ts';

test('a partial city download closes both early and late pictures and preserves its original error', async () => {
  const closed: string[] = [];
  const image = (key: string) => ({
    close: () => {
      closed.push(key);
    },
  });
  const error = new Error('missing copper');
  const sky = new Promise<ReturnType<typeof image>>((resolve) => setTimeout(() => resolve(image('sky')), 2));
  const scene = Promise.resolve({ city: {}, vertices: new Float32Array(1) });
  await assert.rejects(
    artBatch([scene, Promise.resolve(image('atlas')), sky, Promise.reject(error)]),
    (reason) => reason === error,
  );
  assert.deepEqual(closed, ['atlas', 'sky']);
  const result = await artBatch([scene, Promise.resolve(image('replacement'))]);
  assert.equal(result[0].vertices.length, 1);
  assert.equal(typeof result[1].close, 'function');
  assert.equal(closed.length, 2);
  result[1].close();
  assert.deepEqual(closed, ['atlas', 'sky', 'replacement']);
});
