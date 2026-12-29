import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BlurbLine } from '../platform/messages.ts';
import { BlurbPlayer } from './blurb.ts';
import { studio } from './scoreForTests.ts';

const line: BlurbLine = { speaker: 'Iles', text: 'Venn, Search Four.', channel: 'radio', duration: 2 };

/** A speaker whose lines a thread of its own makes, which answers when it is told to. The first line it is asked for
 *  is the one that wakes it: a thread that is "awake" has answered it, and it is left out. */
async function booth(awake = true) {
  const { audio, context, voices } = studio();
  const asked: { said: BlurbLine; answer: (voice: Float32Array) => void; fail: () => void }[] = [];
  const speaker = new BlurbPlayer(audio, audio.destination, (said) => {
    return new Promise((answer, failed) => asked.push({ said, answer, fail: () => failed(Error('stopped')) }));
  });
  const turn = () => new Promise<void>((done) => setImmediate(done));
  if (awake) {
    asked.splice(0)[0]!.answer(made());
    await turn();
  }
  return { speaker, context, voices, asked, turn };
}
const made = () => new Float32Array(2 * 48_000).fill(0.5);

test('a line made elsewhere counts as spoken at once and starts as far in as its caption is', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  speaker.play(line, 0.5, 0.8, -0.2);
  assert.deepEqual([speaker.active, voices.length, asked.length], [true, 0, 1]);
  // Whoever speaks walks on while the line is made.
  speaker.move(0.3, 0.6);
  context.currentTime += 0.25;
  asked[0]!.answer(made());
  await turn();
  const [voice] = voices;
  assert.equal(voice!.offset, 0.75);
  assert.deepEqual([voice!.next!.gain.targets[0]![0], voice!.next!.next!.pan.value], [0.3, 0.6]);
  assert.equal(speaker.active, true);
  context.currentTime += 1.3;
  assert.equal(speaker.active, false, 'it ends with its caption');
  speaker.play(line);
  assert.deepEqual([asked.length, voices.length], [1, 2], 'a line kept is said again without an ask');
});

test('a line stopped, replaced or answered past its end is never heard', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  speaker.play(line);
  speaker.stop();
  assert.equal(speaker.active, false);
  asked[0]!.answer(made());
  await turn();
  assert.equal(voices.length, 0);
  speaker.play({ ...line, text: 'One.' });
  speaker.play({ ...line, text: 'Two.' });
  asked[1]!.answer(made());
  await turn();
  assert.equal(voices.length, 0);
  context.currentTime += 2.1;
  asked[2]!.answer(made());
  await turn();
  assert.deepEqual([voices.length, speaker.active], [0, false]);
});

test('a thread that breaks leaves the line to the page', async () => {
  const { speaker, voices, asked, turn } = await booth();
  speaker.play(line);
  asked[0]!.fail();
  await turn();
  assert.equal(voices.length, 1);
});

test('until its thread has answered once, and after it failed to, the page makes each line at once', async () => {
  const { speaker, voices, asked, turn } = await booth(false);
  speaker.play(line);
  assert.deepEqual([voices.length, asked.length], [1, 1], 'a thread still on its way holds up no line');
  asked[0]!.fail();
  await turn();
  speaker.play({ ...line, text: 'Four.' });
  assert.deepEqual([voices.length, asked.length], [2, 1]);
});

test('dry voices follow the cast, mood and take, independently of room or receiver quality', async () => {
  const { speaker, voices, asked, turn } = await booth();
  const takes: BlurbLine[] = [
    line,
    { ...line, identity: 'crew/41' },
    { ...line, identity: 'crew/41', mood: 'exhausted' },
    { ...line, identity: 'crew/41', mood: 'exhausted', take: 2 },
  ];
  for (const [index, take] of takes.entries()) {
    speaker.play(take);
    assert.equal(asked.length, index + 1);
    asked[index]!.answer(made());
    await turn();
  }
  const latest = voices.at(-1)!.buffer;
  speaker.play({ ...takes.at(-1)!, room: 'helmet', interference: 0.75 }, 0.4);
  assert.equal(asked.length, takes.length);
  assert.equal(voices.at(-1)!.buffer, latest);
  assert.equal(voices.at(-1)!.offset, 0.4);
  speaker.play(line);
  assert.equal(voices.at(-1)!.buffer, voices[0]!.buffer);
});

test('a crossing behind cover while the worker is busy follows the listener and clears without restarting', async () => {
  const { speaker, voices, asked, context, turn } = await booth();
  speaker.play({ ...line, channel: 'near' });
  speaker.move(0.75, 0.45, context.currentTime, 1);
  asked[0]!.answer(made());
  await turn();
  const filter = voices[0]!.next!;
  assert.equal(filter.type, 'lowpass');
  assert.ok(Math.abs(filter.frequency.value - 880) < 0.1);
  const level = filter.next!.next!;
  assert.equal(level.gain.targets[0]![0], 0.75 * 10 ** -0.5);
  assert.equal(level.next!.pan.value, 0.45);
  speaker.move(0.65, 0.48, 1.2);
  assert.equal(level.gain.targets.at(-1)![0], 0.65 * 10 ** -0.5);
  speaker.move(0.53, -0.24, 1.5, 0);
  assert.deepEqual(filter.frequency.targets, [[17500, 1.5]]);
  assert.deepEqual(level.gain.targets.at(-1), [0.53, 1.5]);
  assert.deepEqual(level.next!.pan.targets.at(-1), [-0.24, 1.5]);
  assert.equal(voices.length, 1);
});

test('a seek reuses the in-flight take and starts it through the latest listener path only', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  const local = { ...line, channel: 'near' as const };
  speaker.play(local);
  context.currentTime += 0.2;
  speaker.stop();
  speaker.play({ ...local, room: 'helmet' }, 0.6);
  speaker.move(0.48, -0.47, context.currentTime, 1);
  assert.equal(asked.length, 1);
  context.currentTime += 0.1;
  asked[0]!.answer(made());
  await turn();
  assert.equal(voices.length, 1);
  const voice = voices[0]!;
  assert.ok(Math.abs(voice.offset! - 0.7) < 1e-6);
  assert.equal(voice.next!.type, 'peaking');
  const wall = voice.next!.next!.next!;
  assert.ok(Math.abs(wall.frequency.value - 880) < 0.1);
  const level = wall.next!.next!;
  assert.equal(level.gain.targets[0]![0], 0.48 * 10 ** -0.5);
  assert.equal(level.next!.pan.value, -0.47);
});

test('obsolete replies never allocate, resynthesize, or evict a kept voice', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  const make = context.createBuffer.bind(context);
  let count = 0;
  context.createBuffer = (...args) => {
    count++;
    return make(...args);
  };
  speaker.play(line);
  asked[0]!.answer(made());
  await turn();
  for (let i = 1; i <= 7; i++) {
    speaker.play({ ...line, take: i });
    speaker.stop();
    if (i === 1) asked[i]!.fail();
    else asked[i]!.answer(made());
    await turn();
  }
  speaker.play({ ...line, take: 12 });
  context.currentTime += 3;
  asked.at(-1)!.fail();
  await turn();
  assert.equal(count, 1);
  speaker.play(line);
  assert.equal(voices.length, 2);
  assert.equal(voices[1]!.buffer, voices[0]!.buffer);
});

test('a burst of interruptions keeps one fresh request behind the two submitted jobs', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  for (let take = 1; take <= 20; take++) speaker.play({ ...line, take });
  assert.deepEqual(
    asked.map((item) => item.said.take),
    [1, 2],
  );
  context.currentTime += 0.3;
  asked[0]!.answer(made());
  await turn();
  assert.deepEqual(
    asked.map((item) => item.said.take),
    [1, 2, 20],
  );
  asked[1]!.fail();
  asked[2]!.answer(made());
  await turn();
  assert.equal(voices.length, 1);
  assert.ok(Math.abs(voices[0]!.offset! - 0.3) < 1e-6);
});

test('future direction samples follow the listener before onset, and a cut before onset stays silent', async () => {
  const { speaker, voices, context } = await booth();
  const clip = context.createBuffer(1, 48000, 48000) as unknown as AudioBuffer;
  speaker.playBuffer(clip, 0, 0.4, 0.5, 2);
  speaker.move(0.7, -0.6, 1.3);
  const voice = voices[0]!;
  assert.deepEqual(voice.next!.gain.targets.at(-1), [0.7, 2]);
  assert.equal(voice.next!.next!.pan.value, -0.6);
  speaker.stop(1.99);
  assert.ok(voice.stopTime! < voice.startTime!);
});

test('an effects-only direction never reserves a speech worker or a ducking interval', async () => {
  const { speaker, asked } = await booth();
  speaker.play({ ...line, script: '*static*' });
  assert.equal(asked.length, 0);
  assert.equal(speaker.active, false);
});

test('the dry cache retains exactly twelve seconds and evicts the least recently heard take', async () => {
  const { speaker, asked, turn, voices } = await booth();
  for (let take = 0; take < 6; take++) {
    speaker.play({ ...line, take });
    asked[take]!.answer(made());
    await turn();
  }
  speaker.play({ ...line, take: 0 });
  assert.equal(voices.at(-1)!.buffer, voices[0]!.buffer);
  speaker.play({ ...line, take: 6 });
  asked.at(-1)!.answer(made());
  await turn();
  speaker.play({ ...line, take: 0 });
  assert.equal(voices.at(-1)!.buffer, voices[0]!.buffer);
  speaker.play({ ...line, take: 1 });
  assert.equal(asked.length, 8);
  assert.equal(asked.at(-1)!.said.take, 1);
});

test('an invalid offset cuts a line without spending more time and bad positions stay finite', async () => {
  const { speaker, context, voices, asked, turn } = await booth();
  speaker.play(line, 0, NaN, Infinity);
  asked[0]!.answer(made());
  await turn();
  const voice = voices[0]!;
  assert.equal(voice.next!.gain.targets[0]![0], 0);
  assert.equal(voice.next!.next!.pan.value, 0);
  speaker.move(Infinity, NaN);
  assert.equal(voice.next!.gain.targets.at(-1)![0], 0);
  assert.equal(voice.next!.next!.pan.targets.at(-1)![0], 0);
  context.currentTime += 0.001;
  speaker.play(line, -0.01);
  assert.ok(voice.stopTime! <= context.currentTime + 0.022);
  assert.equal(voices.length, 1);
  assert.equal(speaker.active, false);
});
