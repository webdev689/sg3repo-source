import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FromMusic, ToMusic } from '../music/composer.ts';
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { type AskMusic, soundThread } from './soundThread.ts';
import { PlanetScore } from './planetScore.ts';
import { testBuffer } from './scoreForTests.ts';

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
  const waiting: ((said: FromMusic | Error) => void)[] = [];
  const score = new PlanetScore(
    audio as unknown as BaseAudioContext,
    node() as unknown as AudioNode,
    (ask) => {
      asked.push(ask);
      return new Promise((done, failed) => waiting.push((said) => (said instanceof Error ? failed(said) : done(said))));
    },
    () => told++,
  );
  /** Answers the first ask still waiting. */
  const answer = async (failed = false) => {
    const ask = asked[asked.length - waiting.length]!,
      { turn } = ask;
    const sound = { bed: wave(), tune: wave(), pulse: wave(), fight: wave(), last: null };
    waiting.shift()!(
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
  assert.deepEqual(asked.at(-1), { turn: 1, planet, ask: 'part', index: 2, last: false });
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
  assert.equal(sources.length, 5, 'nothing starts over');
  assert.equal(score.lead?.base, 1);
  score.play('calm', 9.3, 1);
  assert.deepEqual(fight!.to.at(-1), [0, 9.3, 1.5]);
  assert.equal(score.lead, null);
});

test('the way out has its own layer from the next part made after it is called', async () => {
  const { score, asked, answer, sources } = player();
  score.open(planet);
  await answer();
  score.play('last', 2, 1);
  sources.find(({ buffer }) => (buffer as AudioBuffer).length === 1)!.onended!();
  assert.ok(asked.at(-1)!.ask === 'part' && 'last' in asked.at(-1)! && (asked.at(-1) as { last: boolean }).last);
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
  const { score, asked, answer, starts } = player();
  score.open(planet);
  for (let i = 0; i < 3; i++) await answer();
  score.play('calm', 2, 1);
  score.stop(1);
  score.play('calm', 30, 1);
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
