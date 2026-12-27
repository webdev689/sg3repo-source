import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryMs } from '../fetch.ts';
import { loadFirearms, selectView } from './firearmAtlas.ts';

const settle = () => new Promise((done) => setImmediate(done));

test('a gun whose sheet fails to decode is drawn again once a later try works', async (context) => {
  const gun = { icon: '', icon64: '' };
  const data = { Test: { sheet: '', at: [[0, 0, 1, 1]], views: [gun] } };
  let fails = false;
  let now = 1000;
  context.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json(data)));
  context.mock.method(performance, 'now', () => now);
  const warned = context.mock.method(console, 'warn', () => undefined);
  const decode = () => (fails ? Promise.reject(new Error('out of memory')) : Promise.resolve({ close() {} }));
  const kept = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.assign(globalThis, { createImageBitmap: decode });
  context.after(() =>
    kept
      ? Object.defineProperty(globalThis, 'createImageBitmap', kept)
      : Reflect.deleteProperty(globalThis, 'createImageBitmap'),
  );
  await loadFirearms();
  fails = true;
  assert.equal(selectView('Test', 0), undefined);
  await settle();
  assert.equal(warned.mock.callCount(), 1);
  assert.equal(selectView('Test', 0), undefined, 'the frame still draws, without the gun');
  await settle();
  assert.equal(warned.mock.callCount(), 1, 'and asks again only after a pause');
  fails = false;
  now += retryMs;
  selectView('Test', 0);
  await settle();
  assert.ok(selectView('Test', 0));
});
