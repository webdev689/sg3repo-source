import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Answered, type Asked, answer, Caller } from './call.ts';

type Echo = { readonly echo: { readonly ask: string; readonly answer: number } };

/** A caller whose questions are kept in `asked`, as the other side would hear them. */
function callerAsking() {
  const asked: Asked<Echo>[] = [];
  return { asked, caller: new Caller<Echo>((question) => asked.push(question)) };
}

test('each question is numbered, and settled by the answer that carries its number', async () => {
  const { asked, caller } = callerAsking();
  const first = caller.call('echo', 'one');
  const second = caller.call('echo', 'two');
  assert.deepEqual(
    asked.map(({ id, name, ask }) => [id, name, ask]),
    [
      [1, 'echo', 'one'],
      [2, 'echo', 'two'],
    ],
  );
  caller.answered({ kind: 'answer', id: 2, answer: 22 });
  caller.answered({ kind: 'answer', id: 1, answer: 11 });
  assert.deepEqual(await Promise.all([first, second]), [11, 22]);
});

test('an answer that says the work failed refuses its question with why', async () => {
  const { caller } = callerAsking();
  const asking = caller.call('echo', 'one');
  caller.answered({ kind: 'answer', id: 1, failed: 'Error: no canvas' });
  await assert.rejects(asking, /no canvas/);
});

test('when the other side stops, every question waiting and every one after is refused at once', async () => {
  const { asked, caller } = callerAsking();
  const waiting = [caller.call('echo', 'one'), caller.call('echo', 'two')];
  caller.stop(new Error('the game stopped'));
  for (const question of waiting) await assert.rejects(question, /the game stopped/);
  await assert.rejects(caller.call('echo', 'three'), /the game stopped/);
  assert.equal(asked.length, 2, 'nothing more is asked of a side that stopped');
  assert.doesNotThrow(() => caller.answered({ kind: 'answer', id: 1, answer: 1 }), 'a late answer is let go');
});

test('the answering side answers with what the work came to, or with why it failed', async () => {
  const answers: Answered[] = [];
  const post = (answered: Answered) => answers.push(answered);
  answer(1, () => Promise.resolve(7), post);
  answer(2, () => Promise.reject(new Error('no device')), post);
  answer(
    3,
    () => {
      throw new Error('thrown before any promise');
    },
    post,
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(
    answers.sort((one, other) => one.id - other.id),
    [
      { kind: 'answer', id: 1, answer: 7 },
      { kind: 'answer', id: 2, failed: 'Error: no device' },
      { kind: 'answer', id: 3, failed: 'Error: thrown before any promise' },
    ],
  );
});
