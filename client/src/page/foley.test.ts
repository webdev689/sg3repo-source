import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { FoleyBank } from './foley.ts';
import { testBuffer } from './scoreForTests.ts';

const RATE = 44_100;
const LENGTH = RATE;

/** One silent take whose second direction lays a hand, and a drag, where the first lays nothing. */
function bank(): ArrayBuffer {
  const takes = { crawl: [LENGTH, 0, 0, 0, 0, 0, 0, 0, 0] };
  const laid = [
    [2205, 'hand', 0.1],
    [22050, 'drag', 0.05],
  ];
  const text = JSON.stringify({ takes, contacts: { crawl: [[], laid, [], [], [], [], [], []] } });
  const head = new TextEncoder().encode(text.padEnd(text.length + (text.length % 2)));
  const pack = new Uint8Array(4 + head.length + LENGTH * 2);
  new DataView(pack.buffer).setUint32(0, head.length, true);
  pack.set(head, 4);
  return new Uint8Array(deflateSync(pack)).buffer;
}

/** A page's audio whose every recording is 3 s of 0.5 at 48 kHz, but the one named `lost`. */
function studio(lost = '') {
  const audio = {
    createBuffer: testBuffer,
    decodeAudioData: () => {
      const sound = testBuffer(1, 3 * 48_000, 48_000);
      sound.getChannelData(0).fill(0.5);
      return Promise.resolve(sound);
    },
  } as unknown as BaseAudioContext;
  const load = (name: string) =>
    name === lost
      ? Promise.reject(Error('offline'))
      : Promise.resolve(name.startsWith('mission/') ? bank() : new ArrayBuffer(1));
  return { audio, load };
}
const cue = { actor: 1, take: 'crawl', at: [0, 0] as const, gain: 1 };

test('a fall lays each recording where its contact stands, in the direction that has it', async () => {
  const { audio, load } = studio();
  const falls = new FoleyBank();
  const [quiet, laid] = await Promise.all([
    falls.take(audio, load, { ...cue, direction: 0 }),
    falls.take(audio, load, { ...cue, direction: 1 }),
  ]);
  assert.ok(quiet.getChannelData(0).every((value) => value === 0));
  const wave = laid.getChannelData(0);
  assert.equal(
    wave.findIndex((value) => value !== 0),
    2205,
  );
  assert.ok(Math.abs(wave[4000]! - 0.5 * 0.1 * 6.182) < 1e-6);
  // The drag eases in over the hand's long test recording.
  assert.ok(wave[22050 + 4000]! > wave[22050 + 100]!);
  assert.equal(await falls.take(audio, load, { ...cue, direction: 1 }), laid);
});

test('a fall whose recording never loads plays without it', async () => {
  const { audio, load } = studio('freesound/body.hand');
  const wave = (await new FoleyBank().take(audio, load, { ...cue, direction: 1 })).getChannelData(0);
  assert.equal(wave[4000], 0);
  assert.ok(wave[22050 + 4000]! > 0);
});
