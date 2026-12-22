import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSES } from './closes.ts';
import { STEP_MS, SavesForTests, hosted, joined, played, playedToTheAccount, settled } from './hostForTests.ts';
import type { Signed } from './roomHost.ts';
import { inputsBytes } from './pageForTests.ts';

/** A file a run resumes at the breach. */
const AT_THE_BREACH = '{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}';

test('a player joins with the file their account saved last, and each file their run saves is kept for it', async () => {
  const saves = new SavesForTests();
  saves.files.set('returning', AT_THE_BREACH);
  const { host, clock } = hosted(undefined, undefined, saves);
  const returning = await joined(host, '203.0.113.9', 'returning');
  assert.equal(returning.welcome().saved, AT_THE_BREACH);
  const fresh = await joined(host, '198.51.100.7', 'fresh');
  assert.equal(fresh.welcome().saved, null);
  playedToTheAccount(host, clock, fresh);
  await settled();
  const saved = JSON.parse(saves.files.get('fresh') ?? '{}') as {
    alias: string;
    look: unknown;
    intro: { seed: number; commander: boolean };
  };
  assert.equal(saved.alias, 'Kestrel');
  assert.ok(saved.look && Number.isInteger(saved.intro.seed));
  assert.equal(saved.intro.commander, false);
  assert.equal(saves.files.get('returning'), AT_THE_BREACH, 'nothing saved yet');
  assert.deepEqual([fresh.closed, returning.closed], [null, null]);
});

test('a player whose run came out otherwise than their page said is let go to join again', async () => {
  const { host, clock } = hosted();
  const [honest, other] = [await joined(host), await joined(host, '198.51.100.7')];
  const inputs = played(host, honest);
  inputs.send();
  host.message(other, inputsBytes([{ sequence: 1, fingerprint: 1n }]));
  clock.advance(STEP_MS);
  clock.advance(STEP_MS);
  assert.deepEqual([honest.closed, other.closed], [null, CLOSES.disagreed]);
});

test('a player who joins again plays on from the newest file, once the files of their last join are kept', async () => {
  const saves = new SavesForTests();
  const held: (() => void)[] = [];
  // The accounts are slow to keep: each keep waits to be let through.
  const slow = Object.assign(saves, {
    keep: ({ account }: Signed, file: string) =>
      new Promise<void>((done) => held.push(() => (saves.files.set(account, file), done()))),
  });
  const { host, clock } = hosted(undefined, undefined, slow);
  const first = await joined(host, '203.0.113.9', 'same');
  playedToTheAccount(host, clock, first);
  host.closed(first);
  await settled();
  assert.ok(held.length > 0, 'a file waits to be kept');
  const again = joined(host, '203.0.113.9', 'same');
  await settled();
  for (const release of held) release();
  assert.match((await again).welcome().saved ?? '', /"alias":"Kestrel"/);
});

test("a tab that joins while the account's older tab plays on starts from what the older one saved last", async () => {
  const saves = new SavesForTests();
  const loads: (() => void)[] = [];
  // The accounts are slow to load: each load reads the file as it stood when asked, and waits to be let through.
  const slow = Object.assign(saves, {
    load: ({ account }: Signed) => {
      const file = saves.files.get(account) ?? null;
      return new Promise<string | null>((done) => loads.push(() => done(file)));
    },
  });
  const { host, clock } = hosted(undefined, undefined, slow);
  const first = joined(host, '203.0.113.9', 'same');
  await settled();
  loads.shift()?.();
  const older = await first;
  const again = joined(host, '203.0.113.9', 'same');
  await settled();
  playedToTheAccount(host, clock, older);
  for (let turn = 0; turn < 20; turn++) await (loads.shift()?.(), settled());
  assert.deepEqual(older.closed, CLOSES.elsewhere);
  assert.match((await again).welcome().saved ?? '', /"alias":"Kestrel"/);
});

test('a file that cannot be loaded asks the page to try again soon, and is logged', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const saves = Object.assign(new SavesForTests(), { load: () => Promise.reject(new Error('down')) });
  const { host } = hosted(undefined, undefined, saves);
  assert.deepEqual((await joined(host)).closed, CLOSES.signInDown);
  assert.equal(logged.mock.callCount(), 1);
});

test('a file that cannot be kept is logged, and the room plays on', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const saves = Object.assign(new SavesForTests(), { keep: () => Promise.reject(new Error('down')) });
  const { host, clock } = hosted(undefined, undefined, saves);
  const page = await joined(host);
  playedToTheAccount(host, clock, page);
  await settled();
  assert.equal(logged.mock.callCount(), 1);
  assert.equal(page.closed, null);
});

test("each slot of an account has its own file: one commander's run is never made from another's, nor kept over it", async () => {
  const { host, clock, saves } = hosted();
  const second = await joined(host, '203.0.113.9', 'same#1');
  playedToTheAccount(host, clock, second);
  await settled();
  const first = await joined(host, '203.0.113.9', 'same');
  assert.deepEqual(second.closed, CLOSES.elsewhere, 'one account still plays once in a room');
  assert.equal(first.welcome().saved, null);
  assert.deepEqual([...saves.files.keys()], ['same#1']);
});
