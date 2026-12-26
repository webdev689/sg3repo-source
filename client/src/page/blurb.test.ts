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
