import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CrewOrder } from '../../shared/crew/crewOrder.ts';
import { crewOwner, type CommanderFile } from '../../shared/crew/crewOwner.ts';
import { marketKey } from '../../shared/crew/market.ts';
import { marketDesk } from '../../shared/crew/marketDesk.ts';
import { inspectRecruitBoard } from '../../shared/crew/recruitDesk.ts';
import { economy, type Roster } from '../../shared/crew/recruitRoster.ts';
import { crewKeys } from '../../shared/crew/starfarer.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { PLACE_MS, stay } from './places.ts';
import { keepSave } from './saves.ts';

const file: CommanderFile = {
  alias: 'Mariner',
  pledge: 'Jovian',
  soldierServicePoints: 14,
  intro: { seed: 9, kills: 3 },
  haul: { bank: { credits: 426 } },
};
const wallet = (body: unknown) => (JSON.parse(body as string) as Roster).credits;

/** A world with a player at Sol Court, and the commander in their first slot. */
async function world(kept: CommanderFile | null = file) {
  const made = accounts();
  made.clock.now = 20_000 * 86_400_000;
  const { database } = made.deps;
  const token = await made.guest();
  const { id } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = (saved: CommanderFile, slot = 0) =>
    keepSave(database, id, savedGame(slot), JSON.stringify(saved), made.clock.now);
  if (kept) await save(kept);
  const arrive = () => stay(database, 0, [{ account: id, network: 'home', slot: 0 }], [id], made.clock.now);
  await arrive();
  const crew = async (order?: unknown, slot: unknown = 0) =>
    made.ask('POST', '/v1/crew', { token, body: { slot, ...(order !== undefined && { order }) } });
  /** The crew as a page keeps it, to show the counters from. */
  const page = (body: unknown) => () => ({
    getItem: (key: string) => (key === crewKeys('Mariner').primary ? (body as string) : null),
    setItem: () => assert.fail('a page writes no crew of the accounts'),
  });
  const hiring = (body: unknown, mode: 'credits' | 'offer' = 'credits'): CrewOrder => {
    const board = inspectRecruitBoard(page(body), 'Mariner', 'Jovian', made.clock.now, crewOwner(file)!.survivor);
    const action = { kind: 'hire', revision: board.revision, id: board.candidates[0]!.id, mode } as const;
    return { desk: 'recruit', faction: 'Jovian', action };
  };
  const buying = (body: unknown): CrewOrder => {
    const shop = marketDesk(page(body), 'Mariner', 'black', made.clock.now);
    return { desk: 'market', id: 'black', order: { revision: shop.revision, key: marketKey(shop.items[0]!.item) } };
  };
  return { ...made, token, save, arrive, crew, hiring, buying };
}

test('a commander has a crew from their foundry on: their survivor aboard, and what their missions paid', async () => {
  const { crew, save, rows } = await world({ ...file, pledge: null });
  assert.deepEqual((await crew()).body, { crew: null, refused: null });
  assert.equal(await rows('crews'), 0);
  await save(file);
  const { crew: first } = (await crew()).body;
  const { faction, soldiers, squad, credits } = JSON.parse(first as string) as Roster;
  assert.deepEqual([faction, soldiers.length, squad.length, credits], ['Jovian', 1, 1, economy.start + 426]);
  assert.deepEqual((await crew()).body, { crew: first, refused: null }, 'read again as it was kept');
  await save({ ...file, haul: { bank: { credits: 490 } } });
  assert.equal(wallet((await crew()).body['crew']), economy.start + 490);
});

test('a hire and a purchase are paid from the one wallet, and the same one sent twice is paid once', async () => {
  const { crew, hiring, buying } = await world();
  const before = (await crew()).body['crew'];
  const order = hiring(before);
  const [first, second] = [(await crew(order)).body, (await crew(order)).body];
  assert.equal(first['refused'], null);
  assert.equal(wallet(first['crew']), wallet(before) - economy.hire);
  assert.match(second['refused'] as string, /changed/);
  assert.equal(second['crew'], first['crew']);
  const bought = (await crew(buying(first['crew']))).body;
  assert.equal(bought['refused'], null);
  assert.equal(wallet(bought['crew']), wallet(first['crew']) - 15);
  assert.equal((JSON.parse(bought['crew'] as string) as Roster).market!.frags, 1);
});

test('two orders at once never spend the same Credits', async () => {
  const { crew, buying } = await world();
  const before = (await crew()).body['crew'];
  const answers = await Promise.all([crew(buying(before)), crew(buying(before))]);
  assert.equal(answers.filter(({ body }) => body['refused'] === null).length, 1);
  assert.equal(wallet((await crew()).body['crew']), wallet(before) - 15);
});

test('a page sets no price: free offers it was not given, and orders from outside the city, are refused', async () => {
  const { crew, hiring, buying, clock } = await world();
  const before = (await crew()).body['crew'];
  assert.match((await crew(hiring(before, 'offer'))).body['refused'] as string, /No free offers/);
  clock.now += PLACE_MS;
  const away = await crew(buying(before));
  assert.equal(away.status, 409);
  assert.equal((await crew()).body['crew'], before);
  for (const bad of [null, 'hire', { desk: 'recruit' }]) assert.equal((await crew(bad)).status, 400);
  for (const slot of [undefined, 4, '0']) assert.equal((await crew(undefined, slot ?? null)).status, 400);
});

test("a crew goes with its commander, whose slot's next one starts with none of it", async () => {
  const { ask, token, crew, save, rows, hiring } = await world();
  await save(file, 1);
  const other = (await crew(undefined, 1)).body['crew'];
  await crew(hiring((await crew()).body['crew']));
  assert.equal(await rows('crews'), 2);
  await ask('POST', '/v1/commanders/delete', { token, body: { slot: 0 } });
  assert.equal(await rows('crews'), 1);
  assert.deepEqual((await crew()).body, { crew: null, refused: null });
  assert.equal((await crew(undefined, 1)).body['crew'], other);
  await save(file);
  assert.equal(wallet((await crew()).body['crew']), economy.start + 426);
});
