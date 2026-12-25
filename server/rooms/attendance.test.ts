import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../shared/rooms/clockForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { attendance } from './attendance.ts';

/** A copy whose players a test sets, and the accounts it tells, which answer once `answer` is called. */
function copy() {
  const clock = new HandClock();
  const [there, told, letGo] = [new Set<string>(), [] as [string[], string[]][], [] as string[]];
  let waiting: { done: (gone: string[]) => void; fail: (why: Error) => void } | null = null;
  const changed = attendance({
    clock,
    there: () => [...there].map((account) => ({ account, network: 'home', slot: 0 })),
    tell: (people, landed) => {
      told.push([people.map(({ account }) => account), landed]);
      return new Promise((done, fail) => (waiting = { done, fail }));
    },
    letGo: (gone) => letGo.push(...gone),
  });
  const answer = async (gone: string[] | Error = []) => {
    if (gone instanceof Error) waiting!.fail(gone);
    else waiting!.done(gone);
    await settled();
  };
  const comes = (account: string) => {
    there.add(account);
    changed(account);
  };
  const goes = (account: string) => {
    there.delete(account);
    changed(null);
  };
  return { clock, told, letGo, answer, comes, goes };
}

test('a copy says who came as they come, one word at a time, the next saying all that changed meanwhile', async () => {
  const { told, answer, comes, goes } = copy();
  comes('Ada');
  comes('Ben');
  comes('Cal');
  goes('Ben');
  assert.deepEqual(told.splice(0), [[['Ada'], ['Ada']]]);
  await answer();
  assert.deepEqual(told.splice(0), [
    [
      ['Ada', 'Cal'],
      ['Ben', 'Cal'],
    ],
  ]);
  await answer();
  assert.deepEqual(told, []);
});

test('it says so again each minute while anyone is there, and lets go whom the accounts say', async () => {
  const { clock, told, letGo, answer, comes, goes } = copy();
  comes('Ada');
  await answer();
  clock.advance(60_000);
  assert.deepEqual(told.at(-1), [['Ada'], []]);
  await answer(['Ada']);
  assert.deepEqual(letGo, ['Ada']);
  goes('Ada');
  await answer();
  assert.equal(clock.waiting, 0, 'no timer keeps an empty copy awake');
});

test('a word that fails is said again soon, with those who landed by it, and less often while it fails', async ({
  mock,
}) => {
  mock.method(console, 'error', () => undefined);
  const { clock, told, answer, comes, goes } = copy();
  comes('Ada');
  const waits: number[] = [];
  for (let tries = 1; tries <= 8; tries++) {
    await answer(new Error('down'));
    const from = clock.now();
    while (told.length === tries) clock.advance(500);
    waits.push((clock.now() - from) / 1000);
  }
  assert.deepEqual(waits, [1, 2, 4, 8, 16, 32, 60, 60]);
  assert.deepEqual(told.at(-1), [['Ada'], ['Ada']]);
  await answer();
  clock.advance(59_000);
  assert.equal(told.length, 9, 'once heard, it is said each minute again');
  clock.advance(1000);
  await answer(new Error('down'));
  clock.advance(1000);
  assert.deepEqual(told.at(-1), [['Ada'], []], 'and as soon as at first when it fails anew');
  goes('Ada');
  await answer();
  await answer(new Error('down'));
  assert.equal(clock.waiting, 0, 'nor does a word that fails keep an empty copy awake');
});
