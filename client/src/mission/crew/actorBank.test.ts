import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART } from '../../platform/art.ts';
import { finishMetal } from '../../platform/weaponEnamel.ts';
import { actorBank, actorIndex, decodeActor, loadActorIndex } from './actorBank.ts';
import type { Ramp } from './look.ts';

const settled = () => new Promise((done) => setTimeout(done));

test('a soldier whose download fails is no failure of the frame, and is asked for again after a pause', async (t) => {
  const size = ART['mission/crew/armory'][2] - 2048;
  const lengths = Object.fromEntries(Array.from({ length: 55 }, (_, i) => ['K' + i, i ? 1 : size - 54]));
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

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('all fitted actors take a finish on their metal and keep their muzzle contacts', async () => {
    const bytes = readFileSync(join(stage, ART['mission/crew/armory'][0]));
    const directory = actorIndex(new Uint8Array(bytes.subarray(0, 2048)).buffer, bytes.length);
    const head = new Uint32Array(96 * 80).fill(0xffe02bfe);
    const skin: Ramp = ['#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'];
    for (const [key, { start, length }] of directory) {
      const bank = await decodeActor(key, new Blob([new Uint8Array(bytes.subarray(start, start + length))]));
      for (const action of ['Ready', 'ADS', 'Reload'] as const) {
        const frame = Math.floor(bank.clip(key, action).ms.length / 2);
        const bare = bank.cell(key, action, 2, -1, frame, head, skin);
        for (const finish of ['dusk', 'glacier', 'solar'] as const) {
          const coated = bank.cell(key, action, 2, -1, frame, head, skin, undefined, undefined, finish);
          assert.deepEqual(coated.muzzle, bare.muzzle, key);
          let changed = 0;
          for (const [i, c] of bare.pixels.entries()) {
            if (coated.pixels[i] === c) continue;
            assert.equal(coated.pixels[i], finishMetal(c, finish), key);
            changed++;
          }
          assert.ok(changed > 0, key + ' ' + action + ' ' + finish);
        }
      }
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
