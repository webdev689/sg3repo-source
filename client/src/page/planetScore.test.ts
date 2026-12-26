import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FromMusic, ToMusic } from '../music/composer.ts';
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { type AskMusic, soundThread } from './soundThread.ts';
import { PlanetScore } from './planetScore.ts';
import { testBuffer } from './scoreForTests.ts';
import { surge } from './scoreMixer.ts';

const planet: PlanetMusic = { id: 'briar', ground: 'spore', seed: 1 };
const wave = () => [new Float32Array(32), new Float32Array(32)] as [Float32Array, Float32Array];
/** Each part is 16 beats of half a second. */
const PART = 8;

class Param {
  readonly to: [value: number, at: number, over: number][] = [];
  value = 0;
  setTargetAtTime(value: number, when: number, over: number) {
    this.to.push([value, when, over]);
  }
  setValueAtTime(value: number) {
    this.value = value;
  }
  cancelScheduledValues() {}
}
interface Source {
  buffer: unknown;
  to: unknown;
  at: number;
  stops?: number;
  onended?: () => void;
}
function player() {
  const sources: Source[] = [],
    asked: ToMusic[] = [];
  let told = 0;
  const node = () => ({ gain: new Param(), connect: () => undefined, disconnect: () => undefined });
  const audio = {
    currentTime: 1,
    sampleRate: 48_000,
    createGain: node,
    createBuffer: testBuffer,
    createBufferSource() {
      const src: Source & Record<string, unknown> = {
        ...{ buffer: null, to: null, at: -1 },
        connect: (to: unknown) => void (src.to = to),
        disconnect: () => undefined,
        start: (when: number) => void (src.at = when),
        stop: (when: number) => void (src.stops = when),
      };
      sources.push(src);
      return src;
    },
  };
  const waiting: { ask: ToMusic; send: (said: FromMusic | Error) => void }[] = [];
  const score = new PlanetScore(
    audio as unknown as BaseAudioContext,
    node() as unknown as AudioNode,
    (ask) => {
      asked.push(ask);
      return new Promise((done, failed) =>
        waiting.push({ ask, send: (said) => (said instanceof Error ? failed(said) : done(said)) }),
      );
    },
    () => told++,
  );
  /** Answer a pending request, normally the oldest. */
  const answer = async (failed = false, ahead = 0) => {
    const { ask, send } = waiting.splice(ahead, 1)[0]!,
      { turn } = ask;
    const last = ask.ask === 'part' && ask.last ? wave() : null;
    const sound = { bed: wave(), tune: wave(), pulse: wave(), fight: wave(), last };
    send(
      failed
        ? Error('gone')
        : ask.ask === 'part'
          ? { turn, part: { index: ask.index, seconds: PART, layers: sound } }
          : { turn, stings: { 'job.done': wave() } },
    );
    await new Promise((done) => setImmediate(done));
  };
  /** When each part's layers start: the sounds of a part, and not the silent marks between them. */
  const starts = () => [
    ...new Set(sources.flatMap(({ at, buffer }) => ((buffer as AudioBuffer).length > 1 ? [at] : []))),
  ];
  return { score, audio, asked, answer, starts, sources, heard: () => told };
}

test('a planet is made a part ahead, its first part before all else, and each part follows the last', async () => {
  const { score, asked, answer, starts, sources, heard } = player();
  score.open(planet);
  assert.deepEqual(
    asked.map((ask) => (ask.ask === 'part' ? ask.index : ask.ask)),
    [0, 'stings', 1],
  );
  assert.ok(score.making && !score.ready);
  await answer();
  assert.ok(score.ready && !score.making && heard() === 1);
  score.play('calm', 2, 1);
  await answer();
  await answer();
  assert.deepEqual(starts(), [2, 2 + PART], 'back to back');
  // The silent mark that ends as a part begins asks for the next.
  const marks = sources.filter(({ buffer }) => (buffer as AudioBuffer).length === 1);
  marks[0]!.onended!();
  assert.deepEqual(asked.at(-1), { turn: 1, planet, ask: 'part', index: 2, last: true });
  await answer();
  assert.deepEqual(starts(), [2, 2 + PART, 2 + 2 * PART]);
});

test('a part that comes late waits for the next bar, so the beat goes on under it', async () => {
  const { score, audio, answer, starts } = player();
  score.open(planet);
  await answer();
  score.play('calm', 2, 1);
  await answer();
  audio.currentTime = 2 + PART + 0.7;
  await answer();
  assert.deepEqual(starts(), [2, 2 + PART + 2], 'a bar is 2 s');
});

test('a mood only moves the layers: a fight comes in on the half beat, and dies away', async () => {
  const { score, answer, sources } = player();
  score.open(planet);
  await answer();
  score.play('calm', 2, 1);
  const layers = sources.slice(0, 4).map(({ to }) => (to as { gain: Param }).gain),
    [bed, tune, , fight] = layers;
  assert.deepEqual([bed!.value, tune!.value, fight!.value], [1, 1, 0]);
  score.play('fight', 3.1, 1);
  assert.deepEqual(fight!.to.at(-1), [1, 3.25, 0.35]);
  assert.equal(sources.length, 6, 'nothing starts over');
  assert.equal(score.lead?.base, 1);
  surge('planet.fight', score.lead, 3.15);
  assert.deepEqual(fight!.to.at(-1), [1, 3.25, 0.35], 'a shot cannot pull the fight off its beat');
  surge('planet.fight', score.lead, 5);
  assert.deepEqual(fight!.to.at(-2), [1.18, 5, 0.115], 'it still lifts once it is up');
  score.play('calm', 9.3, 1);
  assert.deepEqual(fight!.to.at(-1), [0, 9.3, 1.5]);
  assert.equal(score.lead, null);
});

test('the way out is heard on the next half beat even with two parts booked ahead of it', async () => {
  const { score, asked, answer, sources } = player();
  score.open(planet);
  await answer();
  score.play('calm', 2, 1);
  await answer();
  await answer();
  sources.find(({ buffer }) => (buffer as AudioBuffer).length === 1)!.onended!();
  await answer();
  const last = sources[4]!.to as { gain: Param };
  assert.deepEqual(
    sources.filter(({ to }) => to === last).map((source) => source.at),
    [2, 2 + PART, 2 + 2 * PART],
  );
  assert.equal(last.gain.value, 0);
  score.play('fight', 3.1, 1);
  score.play('last', 3.14, 1);
  assert.equal(asked.length, 4, 'no more work needed for the call');
  assert.deepEqual(last.gain.to, [[1, 3.25, 0.35]]);
  const fight = sources[3]!.to as { gain: Param };
  assert.deepEqual(fight.gain.to, [[1, 3.25, 0.35]], 'the fight still rises on its beat');
  score.play('calm', 15.2, 1);
  assert.deepEqual(last.gain.to.at(-1), [0, 15.2, 1.5]);
});

test('a moment falls on the half beat of what plays, and at once where nothing does', async () => {
  const { score, answer } = player();
  score.open(planet);
  assert.equal(score.sting('job.done'), undefined);
  await answer();
  await answer();
  assert.equal(score.onBeat(5.13), 5.13);
  score.play('calm', 2, 1);
  assert.equal(score.onBeat(5.13), 5.25);
  assert.equal(score.onBeat(5.25), 5.25);
  const sound = score.sting('job.done');
  assert.ok(sound && sound === score.sting('job.done'), 'it is kept');
});

test('off the planet its music dies away, and what was still being made for it is not played', async () => {
  const { score, answer, sources, heard } = player();
  score.open(planet);
  await answer();
  score.play('calm', 2, 1);
  score.open(null);
  assert.ok(sources.every(({ stops }) => stops !== undefined));
  await answer();
  await answer();
  assert.ok(!score.ready && !score.making && heard() === 1);
});

test('music taken up again after it stopped asks for more', async () => {
  const { score, asked, answer, starts, sources } = player();
  score.open(planet);
  for (let i = 0; i < 3; i++) await answer();
  score.play('calm', 2, 1);
  score.stop(1);
  score.play('calm', 30, 1);
  // The old marks still finish when their sources are stopped. They cannot queue extra parts in the new session.
  for (const source of sources) if ((source.buffer as AudioBuffer).length === 1) source.onended!();
  assert.deepEqual(
    asked.slice(3).map((ask) => ask.ask === 'part' && ask.index),
    [2, 3],
  );
  await answer();
  assert.deepEqual(starts(), [2, 2 + PART, 30]);
});

test('a planet whose music cannot be made says so once, for the album to stand in', async () => {
  const { score, answer, heard } = player();
  const { warn } = console;
  console.warn = () => undefined;
  score.open(planet);
  await answer(true);
  await answer(true);
  await answer();
  console.warn = warn;
  assert.ok(!score.making && !score.ready && heard() === 1);
});

test('the thread starts with the first ask, answers in turn, and is started again once it breaks', async () => {
  const threads: { ended: boolean; onmessage?: (event: object) => void; onerror?: (event: object) => void }[] = [];
  const ask: AskMusic = soundThread(() => {
    const thread = { ended: false, postMessage: () => undefined, terminate: () => void (thread.ended = true) };
    threads.push(thread);
    return thread as never;
  });
  assert.equal(threads.length, 0);
  const wants = (index: number) => ask({ turn: 1, planet, ask: 'part', index, last: false });
  const [one, two] = [wants(0), wants(1)];
  threads[0]!.onmessage!({ data: 'first' });
  threads[0]!.onmessage!({ data: 'second' });
  assert.deepEqual(await Promise.all([one, two]), ['first', 'second']);
  const lost = wants(2);
  threads[0]!.onerror!({});
  await assert.rejects(lost);
  assert.ok(threads[0]!.ended, 'the broken one could still answer for the next');
  void wants(3);
  assert.equal(threads.length, 2);
});

test('a reply for the second part waits for the first before starting a new score', async () => {
  const { score, answer, heard, starts } = player();
  score.open(planet);
  await answer(false, 2);
  assert.ok(!score.ready && score.making);
  assert.equal(heard(), 0);
  await answer();
  score.play('last', 2, 1);
  assert.deepEqual(starts(), [2, 2 + PART]);
  await answer();
  await score.settled();
  assert.equal(heard(), 1);
});

test('a change of terrain under the same id discards late parts and failed requests', async () => {
  const { score, asked, answer, heard, starts } = player();
  score.open(planet);
  score.open({ ...planet, ground: 'frost' });
  assert.equal(asked.length, 6);
  await answer(true);
  await answer();
  await answer();
  assert.ok(score.making && !score.ready);
  assert.equal(heard(), 0);
  assert.equal(score.sting('job.done'), undefined);
  await answer();
  score.play('near', 4, 1);
  assert.deepEqual(starts(), [4]);
  assert.equal(heard(), 1);
});
