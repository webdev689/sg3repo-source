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

test('a word that fails is said again, with those who landed by it', async ({ mock }) => {
  mock.method(console, 'error', () => undefined);
  const { clock, told, answer, comes } = copy();
  comes('Ada');
  await answer(new Error('down'));
  clock.advance(60_000);
  assert.deepEqual(told.at(-1), [['Ada'], ['Ada']]);
});
