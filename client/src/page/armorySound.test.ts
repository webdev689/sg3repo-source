// When each take of a gun's reload is heard, by how fast the gun is reloaded.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { FOUNDRY_MODELS, weaponStats } from '../../../shared/armory.ts';
import { ART } from '../platform/art.ts';
import { ArmorySound } from './armorySound.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

const near = (value: number, wanted: number, what: string) =>
  assert.ok(Math.abs(value - wanted) < 1e-6, `${what} at ${value}, not ${wanted}`);

test('a reload half as fast again has its takes two thirds as far apart, each at its own pitch', async () => {
  const { audio, load, voices, context } = studio();
  const events = {
    reloadHorizon0: [
      ['cell', 240, 1, 1.1],
      ['lock', 900, 1, 0.9],
    ],
  };
  const header = new TextEncoder().encode(JSON.stringify({ takes: { cell: [0, 1], lock: [0, 1] }, events }));
  const sheet = new ArrayBuffer(6 + header.length);
  new DataView(sheet).setUint32(0, header.length, true);
  new Uint8Array(sheet, 4).set(header);
  const score = new Score((name) => (name === 'mission/arms/cues' ? Promise.resolve(sheet) : load(name)));
  score.unlock(audio);
  await score.ready();
  const heard = async (pace?: number) => {
    const before = voices.length;
    context.currentTime += 3;
    score.fx('reloadHorizon0', 0, 1, undefined, undefined, pace);
    await new Promise((done) => setImmediate(done));
    return voices
      .slice(before)
      .map((voice) => [voice.startTime! - context.currentTime, voice.playbackRate.value] as const);
  };
  const [stock, quick] = [await heard(), await heard(1.5)];
  assert.equal(quick.length, 2);
  near(stock[1]![0] - stock[0]![0], 0.66, 'the lock after the cell');
  near(quick[1]![0] - quick[0]![0], 0.44, 'the lock after the cell');
  near(quick[0]![0] - 0.16, stock[0]![0] - 0.24, 'the cell');
  assert.deepEqual(
    quick.map(([, pitch]) => pitch),
    stock.map(([, pitch]) => pitch),
  );
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('every gun reloaded in one second has its last take before the second is up', async () => {
    const bytes = readFileSync(resolve(stage, ART['mission/arms/cues'][0]));
    const load = () => Promise.resolve(Uint8Array.from(bytes).buffer);
    const own = { getChannelData: () => new Float32Array(1 << 17) };
    const audio = {
      currentTime: 0,
      createBuffer: () => own,
      decodeAudioData: () => Promise.resolve({}),
    } as unknown as BaseAudioContext;
    const kit = new ArmorySound();
    const heard = async (name: string, pace?: number) => {
      const takes: { when: number; rate: number }[] = [];
      await kit.play(
        audio,
        load,
        name,
        1,
        0,
        () => true,
        ({ rate }, when) => takes.push({ when: when - 1, rate }),
        pace,
      );
      return takes;
    };
    for (const weapon of Object.values(FOUNDRY_MODELS).flat())
      for (const bit of [0, 1]) {
        const name = 'reload' + weapon + bit;
        const family = Object.values(FOUNDRY_MODELS).find((models) => (models as readonly string[]).includes(weapon))!;
        const { reload } = weaponStats(2 * (family as readonly string[]).indexOf(weapon) + bit);
        const [stock, quick] = [await heard(name), await heard(name, reload)];
        assert.ok(stock.length, name);
        assert.deepEqual(
          quick.map(({ rate }) => rate),
          stock.map(({ rate }) => rate),
          name,
        );
        for (const [index, { when }] of quick.entries()) {
          near(when, stock[index]!.when / reload, name);
          assert.ok(when < 1, `${name}: a take ${when} s in`);
        }
      }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
