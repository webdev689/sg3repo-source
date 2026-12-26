import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSES } from './closes.ts';
import { STEP_MS, SavesForTests, hosted, joined, played, playedToTheAccount, settled } from './hostForTests.ts';
import { openRoomDoor } from './roomDoor.ts';
import { KEEP_AGAIN_MOST_MS, KEEP_APART_MS, type Signed } from './roomHost.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';
import { inputsBytes } from './pageForTests.ts';

/** A room whose players' runs save the files the test says, each once. */
function savingDoor() {
  let file: string | null = null;
  const kept = () => {
    const saved = file;
    file = null;
    return saved;
  };
  return { door: { ...openRoomDoor(ROOM_WASM), kept }, saving: (next: string) => void (file = next) };
}

test('all that is kept beside a commander’s file is, each by itself, and says whether it was', async () => {
  const kept: string[] = [];
  let down = true;
  const keep = (_whose: Signed, paid: string) =>
    down ? Promise.reject(new Error('no answer')) : Promise.resolve(paid !== 'refused' && kept.push(paid) > 0);
  const { host, clock } = hosted(undefined, undefined, Object.assign(new SavesForTests(), { keep }));
  const pass = async (times: number) => {
    for (let time = 0; time < times; time++) {
      clock.advance(KEEP_AGAIN_MOST_MS);
      await settled();
    }
  };
  const ada = { account: 'ada', slot: 0 };
  const all = ['first', 'refused', 'second'].map((paid) => host.keep(ada, paid));
  await pass(3);
  down = false;
  await pass(6);
  assert.deepEqual(
    [await Promise.all(all), kept],
    [
      [true, false, true],
      ['first', 'second'],
    ],
  );
  down = true;
  const lost = host.keep(ada, 'third');
  await pass(40);
  assert.equal(await lost, false, 'nor is one that is let go said to be kept');
});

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
      new Promise<boolean>((done) => held.push(() => (saves.files.set(account, file), done(true)))),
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

test('a file the accounts could not keep is tried again until they do, and a join waits for it', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const saves = new SavesForTests();
  const keep = saves.keep.bind(saves);
  let down = true;
  let tries = 0;
  Object.assign(saves, {
    keep: (whose: Signed, file: string, first: boolean) => (
      tries++,
      down ? Promise.reject(new Error('down')) : keep(whose, file, first)
    ),
  });
  const { host, clock } = hosted(undefined, undefined, saves);
  const page = await joined(host, '203.0.113.9', 'same');
  playedToTheAccount(host, clock, page);
  host.closed(page);
  for (let second = 0; second < 20; second++) {
    await settled();
    clock.advance(1000);
  }
  await settled();
  assert.ok(tries > 3, `${tries} tries in twenty seconds`);
  assert.equal(logged.mock.callCount(), 1, 'said once an outage');
  const again = joined(host, '203.0.113.9', 'same');
  await settled();
  down = false;
  clock.advance(KEEP_AGAIN_MOST_MS);
  assert.match((await again).welcome().saved ?? '', /"alias":"Kestrel"/);
  assert.equal(saves.files.size, 1);
});

test('a newer file takes the place of one still waiting to be kept, and one the accounts refuse is not tried again', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const { door, saving } = savingDoor();
  const asked: string[] = [];
  let answer: () => Promise<boolean> = () => Promise.reject(new Error('down'));
  const saves = Object.assign(new SavesForTests(), {
    keep: (_whose: Signed, file: string) => (asked.push(file), answer()),
  });
  const { host, clock } = hosted(undefined, door, saves);
  const page = await joined(host);
  for (const file of ['"first"', '"second"', '"third"']) {
    saving(file);
    clock.advance(STEP_MS);
    clock.advance(STEP_MS);
    await settled();
  }
  assert.deepEqual(asked, ['"first"']);
  answer = () => Promise.resolve(false);
  for (let second = 0; second < 10; second++) await (clock.advance(1000), settled());
  assert.deepEqual(asked, ['"first"', '"third"']);
  assert.equal(page.closed, null);
});

test('a run that saves on every tick is kept once in a while, its newest file, and at once when its player leaves', async () => {
  const { door, saving } = savingDoor();
  const asked: string[] = [];
  const saves = Object.assign(new SavesForTests(), {
    keep: (_whose: Signed, file: string) => (asked.push(file), Promise.resolve(true)),
  });
  const { host, clock } = hosted(undefined, door, saves);
  const page = await joined(host, '203.0.113.9', 'same');
  let count = 0;
  const saveFor = async (millis: number) => {
    for (const until = clock.now() + millis; clock.now() < until;) {
      saving(`"${++count}"`);
      clock.advance(STEP_MS);
      await settled();
    }
  };
  await saveFor(3 * KEEP_APART_MS);
  assert.ok(asked.length >= 3 && asked.length <= 4, `${asked.length} keeps in ${3 * KEEP_APART_MS} ms`);
  saving('"last"');
  host.closed(page);
  await settled();
  assert.equal(asked.at(-1), '"last"', 'kept as they leave, not after the wait');
});

test('a run that saves on every tick is kept no more often once its player joins from another tab', async () => {
  const { door, saving } = savingDoor();
  let [kept, heard] = [0, 0];
  // The accounts take more than a tick over each, so a newer file always waits.
  const keep = () => new Promise<boolean>((over) => clock.after(20, () => over(++kept > 0)));
  // Its page plays on all the while.
  const plays = { ...door, received: () => ++heard };
  const { host, clock } = hosted(undefined, plays, Object.assign(new SavesForTests(), { keep }));
  const saveFor = async (millis: number) => {
    for (const until = clock.now() + millis; clock.now() < until;) {
      saving(`"${clock.now()}"`);
      clock.advance(STEP_MS);
      await settled();
    }
  };
  await joined(host, '203.0.113.9', 'same');
  await saveFor(5000);
  const again = joined(host, '203.0.113.9', 'same');
  await saveFor(1000);
  kept = 0;
  await saveFor(60_000);
  assert.ok(kept >= 19 && kept <= 22, `${kept} keeps in a minute`);
  await again;
});

test('a player who joins again waits for every file of theirs to be kept, and not between them', async () => {
  const { door, saving } = savingDoor();
  const kept: string[] = [];
  const keep = (_whose: Signed, file: string) =>
    new Promise<boolean>((over) => clock.after(100, () => over(kept.push(file) > 0)));
  const { host, clock } = hosted(undefined, door, Object.assign(new SavesForTests(), { keep }));
  await joined(host, '203.0.113.9', 'same');
  // One is under way, a newer one waits, and so does one of another of their commanders.
  for (const file of ['"older"', '"newer"']) {
    saving(file);
    for (let tick = 0; tick < 2; tick++) clock.advance(STEP_MS);
  }
  void host.keep({ account: 'same', slot: 1 }, '"another"');
  let back = false;
  void joined(host, '203.0.113.9', 'same').then(() => (back = true));
  for (let time = 0; time < KEEP_APART_MS / 2; time += STEP_MS) {
    await settled();
    clock.advance(STEP_MS);
  }
  assert.deepEqual([back, kept], [true, ['"older"', '"newer"', '"another"']]);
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

test('a commander deleted while their room still plays them is not kept again', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const { door, saving } = savingDoor();
  const saves = new SavesForTests();
  const { host, clock } = hosted(undefined, door, saves);
  const page = await joined(host, '203.0.113.9', 'same');
  const save = async (file: string) => {
    saving(file);
    clock.advance(KEEP_APART_MS);
    await settled();
    clock.advance(KEEP_APART_MS);
    await settled();
  };
  await save('"new"');
  await save('"played on"');
  assert.deepEqual([...saves.files.values()], ['"played on"']);
  saves.files.clear();
  await save('"back again"');
  host.closed(page);
  await settled();
  assert.equal(saves.files.size, 0);
  const anew = await joined(host, '203.0.113.9', 'same');
  assert.equal(anew.welcome().saved, null);
  await save('"another"');
  assert.deepEqual([...saves.files.values()], ['"another"'], 'and the next in their place is');
});
