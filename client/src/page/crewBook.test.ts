import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { crewOf, now } from '../../../shared/crew/crewForTests.ts';
import { marketKey } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { inspectRecruitBoard } from '../../../shared/crew/recruitDesk.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import type { Choice } from '../platform/messages.ts';
import { CrewBooks } from './crewBook.ts';

const alias = 'Mariner';
const { primary } = crewKeys(alias);
const order: CrewOrder = { desk: 'market', id: 'Jovian', order: { revision: '1', key: 'throwable/Frag' } };

test('online the crew is only what the accounts said for that commander, and an order goes to them', async () => {
  const sent: Choice[] = [];
  const books = new CrewBooks((choice) => sent.push(choice));
  const device = () => assert.fail("this browser's own crews are not read online");
  const book = books.book({ alias, localCrew: false }, 1, device);
  assert.throws(() => book.open(), /have not said/);
  let updates = 0;
  const unwatch = book.watch(() => void updates++);
  const [bought, read] = [book.ask(order), book.ask()];
  assert.deepEqual(sent, [
    { kind: 'crew', ask: 1, order },
    { kind: 'crew', ask: 2 },
  ]);
  books.heard({ kind: 'crew', slot: 1, crew: 'as it is', ask: 1, refused: 'The board changed.' });
  await assert.rejects(bought, /The board changed/);
  books.heard({ kind: 'crew', slot: 1, crew: 'as it is', ask: 2, refused: null });
  await read;
  assert.equal(updates, 1, 'the same crew again is no news');
  assert.equal(book.open().getItem(primary), 'as it is');
  assert.throws(() => book.open().setItem(primary, 'mine'), /Only the accounts/);
  assert.throws(() => books.book({ alias, localCrew: false }, 0, device).open(), /have not said/);
  assert.equal(book.titles(), null, 'nor have the accounts said their titles');
  const titles = { earned: [9], tasks: { defenses: 100 } };
  const said = { kind: 'crew', slot: 1, crew: 'as it is', titles, refused: null } as const;
  books.heard(said);
  books.heard(said);
  assert.deepEqual([book.titles(), updates], [titles, 2], 'a task that counts is a change, once');
  unwatch();
  books.heard({ kind: 'crew', slot: 1, crew: null, refused: null });
  assert.equal(updates, 2);
  assert.equal(book.open().getItem(primary), null);
});

test("the desks' day and an injury's end are the accounts' and not this device's, however far off it is", () => {
  const [hour, day] = [3_600_000, 86_400_000];
  const crew = crewOf(2);
  const midnight = Math.ceil(now / day) * day;
  for (const ahead of [-5, 5]) {
    // An hour past midnight, or before it, by the accounts, so the device has another day.
    const theirs = midnight + (ahead < 0 ? 1 : -1) * hour;
    mock.timers.enable({ apis: ['Date'], now: theirs + ahead * hour });
    const books = new CrewBooks(() => undefined);
    const book = books.book({ alias, localCrew: false }, 0, crew.open);
    assert.equal(book.now(), theirs + ahead * hour, 'the device’s until the accounts have said theirs');
    const said = { kind: 'crew', slot: 0, crew: crew.kept.values().next().value!, refused: null } as const;
    let heard = 0;
    book.watch(() => void (heard = book.now()));
    books.heard({ ...said, now: theirs });
    assert.equal(heard, theirs, 'known before the crew is drawn');
    mock.timers.setTime(theirs + ahead * hour + 1000);
    assert.equal(book.now(), theirs + 1000);
    for (const id of ['Crimson', 'Jovian', 'atelier'] as const)
      assert.equal(
        marketDesk(book.open, alias, id, book.now()).revision,
        marketDesk(crew.open, alias, id, theirs + 1000).revision,
      );
    const list = (time: number) => inspectRecruitBoard(crew.open, alias, 'Jovian', time, crew.owner.survivor);
    assert.equal(list(book.now()).revision, list(theirs + 1000).revision);
    books.heard({ ...said, now: theirs + 60_000 });
    assert.equal(book.now(), theirs + 60_000, 'the same crew again still says the time');
    books.heard({ kind: 'crew', slot: 0, refused: 'down' });
    assert.equal(book.now(), theirs + 60_000);
    mock.timers.reset();
  }
});

test("alone an order is done in this browser's storage, with nothing asked of the game", async () => {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  syncCrew(open, { alias, faction: 'Jovian', earned: 300 });
  const book = new CrewBooks(() => assert.fail('nothing to ask')).book({ alias, localCrew: true }, 0, open);
  const shop = () => marketDesk(book.open, alias, 'Jovian');
  const { revision, items } = shop();
  await book.ask({
    desk: 'market',
    id: 'Jovian',
    order: { revision, key: marketKey(items.find(({ item }) => item.kind === 'throwable')!.item) },
  });
  assert.equal(shop().items.find(({ item }) => item.kind === 'throwable')!.owned, 1);
  await assert.rejects(book.ask(order), /changed/);
});

test('a watcher that stops and watches again while it is called is called once for each changed crew', () => {
  const books = new CrewBooks(() => assert.fail('nothing to ask'));
  const book = books.book({ alias, localCrew: false }, 0, () => assert.fail('not read online'));
  let updates = 0;
  const watch = (): (() => void) =>
    book.watch(() => {
      assert.ok(++updates < 10, 'the watchers are gone through without end');
      unwatch();
      unwatch = watch();
    });
  let unwatch = watch();
  for (const crew of ['one', 'two']) books.heard({ kind: 'crew', slot: 0, crew, refused: null });
  assert.equal(updates, 2);
});

test('only a settled badge that advances a local recruit announces a service promotion', async () => {
  const { open, have, crew } = crewOf(1, alias);
  have((roster) => addCargo(roster, 'badge', 0, 2));
  const books = new CrewBooks(() => assert.fail('local badges settle on the device'));
  const awards: number[][] = [];
  books.progress.announce = (events) => {
    for (const event of events) {
      assert.equal(event.kind, 'soldier');
      awards.push([event.from, event.to, event.gain]);
    }
  };
  const book = books.book({ alias, localCrew: true }, 0, open);
  const badge = (): CrewOrder => ({
    desk: 'market',
    id: 'Jovian',
    order: { revision: marketDesk(book.open, alias, 'Jovian').revision, key: 'badge/' + crew().soldiers[0]!.id },
  });
  await book.ask(badge());
  assert.equal(awards.length, 0);
  const second = badge();
  await book.ask(second);
  await assert.rejects(book.ask(second), /changed/);
  assert.equal(crew().soldiers[0]!.rank, 'Trooper');
  assert.deepEqual(awards, [[0, 1, 5]]);
});
