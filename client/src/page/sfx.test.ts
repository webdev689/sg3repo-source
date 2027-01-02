import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioBank, loadEarly, type LoadAudio } from './audioBank.ts';
import { eventTake } from './eventTake.ts';
import { Takes } from './scoreTables.ts';
import { selected, SOUNDS, ROOMS, soundOf, takesOf, gainOf } from '../platform/soundSheet.ts';
import { effectGain } from './soundMeasure.ts';
import { sfxBank, sfxBytes } from './sfx.ts';
import { sfxFixture } from './sfxFixture.ts';
import { studio } from './scoreForTests.ts';
import { shapeTake } from './shapeTake.ts';

test('the sheet selects by event, preserves every retention and leaves player weapons alone', () => {
  const names = Object.keys(SOUNDS).filter(selected);
  assert.equal(names.length, 193);
  assert.equal(Object.values(ROOMS).filter((room) => room.sfx !== undefined).length, 5);
  for (const name of [
    'awakening',
    'roar',
    'arrive',
    'transmat',
    'flyby',
    'convoy',
    'buzz',
    'deploy',
    'axis.wake',
    'axis.open',
    'axis.front',
    'gun',
    'beam',
    'auto',
    'gatling',
    'plasma',
    'bladeDraw',
    'bladeLight1',
    'reloadCrimson',
  ]) {
    assert.ok(SOUNDS[name], name);
    assert.equal(selected(name), undefined, name);
  }
  assert.ok(
    !names.some(
      (name) => name.startsWith('blade') || name.startsWith('reload') || SOUNDS[name]?.recording?.startsWith('guns/'),
    ),
  );
  assert.equal(selected('strike.flyby'), 'sfx/strike.flyby');
  assert.equal(selected('shrike.lock'), 'sfx/shrike.lock');
});

test('early, page and panel readers share one download and hand out independent byte slices', async () => {
  let requests = 0;
  const load: LoadAudio = (name) => {
    if (name !== 'sfx-01/bank') return Promise.resolve(new ArrayBuffer(0));
    requests++;
    return Promise.resolve(sfxFixture('step'));
  };
  const early = loadEarly(load);
  const [left, right] = await Promise.all([sfxBytes(early, 'step'), sfxBytes(load, 'step')]);
  new Uint8Array(left)[0] = 0;
  assert.equal(new Uint8Array(right)[0], 42);
  assert.equal(requests, 1);
  await assert.rejects(sfxBytes(load, 'constructor'), /Missing/);
});

test('bad size, version and out-of-range clip tables fail before any decode', async () => {
  await assert.rejects(
    sfxBytes(() => Promise.resolve(new ArrayBuffer(0)), 'step'),
    /Incomplete/,
  );
  for (const [version, size] of [
    [2, 1],
    [1, 0],
    [1, 99999999],
  ] as const) {
    const bytes = sfxFixture('step');
    const text = new TextEncoder().encode(JSON.stringify({ version, cues: { step: [0, size] } }));
    new DataView(bytes).setUint32(0, text.length, true);
    new Uint8Array(bytes, 4).set(text);
    await assert.rejects(
      sfxBytes(() => Promise.resolve(bytes), 'step'),
      /SFX/,
    );
  }
});

test('the approved fall shares one decode and ignores the old speed and route trim', async () => {
  const { audio, labels, decoded } = studio();
  labels[42] = 'approved';
  const bank = new AudioBank(audio, () => Promise.resolve(sfxFixture('bwDeath', 'bwDeathR')));
  const [left, right] = await Promise.all([bank.buffer('sfx/bwDeath'), bank.buffer('sfx/bwDeathR')]);
  assert.ok(left?.approved);
  assert.equal(left.buffer, right?.buffer);
  assert.deepEqual(decoded, ['approved']);
  const take = eventTake(audio, bank, new Takes(), 'bwDeathR', 1.1, 0.5)!;
  assert.equal(take.cached?.buffer, left.buffer);
  const played = take.play(left);
  assert.equal(played.rate, 1.1);
  assert.ok(Math.abs(effectGain('bwDeathR', played) - 0.5 * gainOf(soundOf('bwDeathR').sfx!)) < 1e-5);
});

test('a retired biome cannot come back through an unfinished decode', async () => {
  const { audio, labels } = studio();
  labels[42] = 'spore';
  const bank = new AudioBank(audio, () => Promise.resolve(sfxFixture('air.land.spore')));
  const key = 'sfx/air.land.spore';
  const pending = bank.buffer(key);
  bank.landscape('frost');
  await pending;
  assert.equal(bank.count, 0);
  assert.equal(bank.peek(key), undefined);
});

test('move attacks fade in from silence and a dodge warning keeps its full time', () => {
  const { audio } = studio();
  const source = audio.createBuffer(1, 48000, 48000);
  source.getChannelData(0).fill(0.02);
  const move = shapeTake(audio, 'move.crouch', source);
  assert.equal(move.getChannelData(0)[0], 0);
  assert.ok(move.duration < source.duration);
  const tell = shapeTake(audio, 'bwWindup', source);
  assert.equal(tell.duration, source.duration);
  assert.ok(tell.getChannelData(0)[4800]! > source.getChannelData(0)[4800]!);
  assert.equal(tell.getChannelData(0)[47000], source.getChannelData(0)[47000]);
});

/** The page's sounds with a bank that comes only once the test says so. */
function late(...names: string[]) {
  const { audio, load, labels, decoded } = studio();
  labels[42] = 'approved';
  let arrive = () => {};
  const coming = new Promise<ArrayBuffer>((resolve) => {
    arrive = () => resolve(sfxFixture(...names));
  });
  const bank = new AudioBank(audio, (name) => (name === 'sfx-01/bank' ? coming : load(name)));
  const play = (name: string) => eventTake(audio, bank, new Takes(), name, 1, 1)!;
  return { bank, decoded, arrive, play };
}
/** What `read` gives while the bank is still on its way. */
const meanwhile = <Given>(read: Promise<Given>) =>
  Promise.race([read, new Promise<'silent'>((resolve) => setTimeout(resolve, 100, 'silent'))]);

test('an effect, a room and a strike play their old recordings while the bank downloads, then the new', async () => {
  const { bank, arrive, play } = late('step', 'room.bridge', 'strike.near');
  const step = await meanwhile(play('step').read());
  assert.ok(step && step !== 'silent', 'the step is heard');
  assert.ok(!step.approved);
  const room = await meanwhile(bank.room('bridge'));
  assert.ok(room && room !== 'silent', 'the room is heard');
  assert.ok(!room.approved);
  bank.ready(['strike.near']);
  const warming = bank.warm().catch(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(takesOf(soundOf('strike.near')).every((id) => bank.peek(id)));
  assert.ok(bank.peek('metalstep'), 'the first footfall is ready');
  assert.ok(bank.peek('fight.near'), 'a sound with no approved take never waits for the bank');
  arrive();
  await warming;
  assert.ok(play('step').cached?.approved);
  assert.ok((await bank.room('bridge'))?.approved);
  assert.ok(bank.peek('sfx/strike.near')?.approved);
});

test('a bank that fails once is asked for again, and its takes replace the old ones in the same session', async ({
  mock,
}) => {
  mock.timers.enable({ apis: ['Date'] });
  const { audio, load, labels } = studio();
  labels[42] = 'approved';
  let asked = 0;
  const bank = new AudioBank(audio, (name) => {
    if (name !== 'sfx-01/bank') return load(name);
    return asked++ ? Promise.resolve(sfxFixture('step', 'drive.motor')) : Promise.reject(Error('offline'));
  });
  const play = () => eventTake(audio, bank, new Takes(), 'step', 1, 1)!;
  await bank.warm().catch(() => undefined);
  const step = play().cached;
  assert.ok(step && !step.approved, 'the old step plays at once');
  play();
  assert.equal(asked, 1, 'a failed bank is left alone for a while');
  mock.timers.tick(5100);
  assert.ok(!play().cached?.approved);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(asked, 2);
  assert.ok(play().cached?.approved);
  assert.ok(bank.peek('sfx/drive.motor')?.approved, 'a held loop, which only looks for what is in hand, has its take');
});

test('a bank that keeps failing is asked for less and less often', async ({ mock }) => {
  mock.timers.enable({ apis: ['Date'] });
  const asked: number[] = [];
  const load = () => {
    asked.push(Date.now() / 1000);
    return Promise.reject(Error('offline'));
  };
  for (let second = 0; second <= 3600; second++) {
    await sfxBank(load).catch(() => undefined);
    mock.timers.tick(1000);
  }
  assert.deepEqual(asked.slice(0, 4), [0, 5, 15, 35]);
  assert.ok(asked.length < 20, `${asked.length} downloads in an hour`);
});
