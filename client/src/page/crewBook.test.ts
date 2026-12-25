import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { marketKey } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import type { Choice } from '../platform/messages.ts';
import { CrewBooks } from './crewBook.ts';

const alias = 'Mariner';
const { primary } = crewKeys(alias);
const order: CrewOrder = { desk: 'market', id: 'black', order: { revision: '1', key: 'throwable/Frag' } };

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
  unwatch();
  books.heard({ kind: 'crew', slot: 1, crew: null, refused: null });
  assert.equal(updates, 1);
  assert.equal(book.open().getItem(primary), null);
});

test("alone an order is done in this browser's storage, with nothing asked of the game", async () => {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  syncCrew(open, { alias, faction: 'Jovian', earned: 300 });
  const book = new CrewBooks(() => assert.fail('nothing to ask')).book({ alias, localCrew: true }, 0, open);
  const shop = () => marketDesk(book.open, alias, 'black');
  const { revision, items } = shop();
  await book.ask({ desk: 'market', id: 'black', order: { revision, key: marketKey(items[0]!.item) } });
  assert.equal(shop().items[0]!.owned, 1);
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
