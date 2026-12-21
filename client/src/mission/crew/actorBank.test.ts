import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../../platform/art.ts';
import { actorBank, loadActorIndex } from './actorBank.ts';

const settled = () => new Promise((done) => setTimeout(done));

test('a soldier whose download fails is no failure of the frame, and is asked for again after a pause', async (t) => {
  const size = ART['mission/crew/armory'][2] - 2048;
  const lengths = Object.fromEntries(Array.from({ length: 56 }, (_, i) => ['K' + i, i ? 1 : size - 55]));
  const header = new Blob([JSON.stringify(lengths).padEnd(2048)]);
  let asked = 0;
  t.mock.method(globalThis, 'fetch', () => {
    if (asked++ === 0) return Promise.resolve(new Response(header, { status: 206 }));
    return Promise.reject(new TypeError('Failed to fetch'));
  });
  const warned = t.mock.method(console, 'warn', () => undefined);
  let now = 60_000;
  t.mock.method(performance, 'now', () => now);
  await loadActorIndex();
  for (let frame = 0; frame < 3; frame++) {
    assert.equal(actorBank('K1'), undefined);
    await settled();
  }
  assert.deepEqual([asked, warned.mock.callCount()], [2, 1], 'one ask, not one a frame');
  now += 5000;
  assert.equal(actorBank('K1'), undefined);
  await settled();
  assert.equal(asked, 3, 'asked again');
});
