import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMovingSkin } from '../../shared/armory.ts';
import { sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { CrewOrder } from '../../shared/crew/crewOrder.ts';
import { crewOwner, type CommanderFile } from '../../shared/crew/crewOwner.ts';
import { countCargo } from '../../shared/crew/cargo.ts';
import { boardOf, gearDesk } from '../../shared/crew/gearDesk.ts';
import { badgeXP } from '../../shared/crew/factionDesk.ts';
import { protectionCost, protectionSlot } from '../../shared/crew/protection.ts';
import { marketKey } from '../../shared/crew/market.ts';
import { marketDesk } from '../../shared/crew/marketDesk.ts';
import { diagnose, HEALS } from '../../shared/crew/medical.ts';
import { quarters } from '../../shared/crew/quarters.ts';
import { inspectRecruitBoard } from '../../shared/crew/recruitDesk.ts';
import { economy, type Roster } from '../../shared/crew/recruitRoster.ts';
import { crewKeys } from '../../shared/crew/starfarer.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { pay } from './earnings.ts';
import { recordAt } from '../../shared/crew/titleTasks.ts';
import { crewOf } from './crews.ts';
import { PLACE_MS, stay } from './places.ts';
import { deleteSave, keepSave, loadSave } from './saves.ts';

const file: CommanderFile = {
  alias: 'Mariner',
  pledge: 'Jovian',
  soldierServicePoints: 30,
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
    keepSave(database, id, savedGame(slot), JSON.stringify(saved), made.clock.now, true);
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
  const buying = (body: unknown, kind: 'throwable' | 'outfit' = 'throwable'): CrewOrder => {
    const counter = kind === 'outfit' ? 'atelier' : 'Jovian';
    const shop = marketDesk(page(body), 'Mariner', counter, made.clock.now);
    return {
      desk: 'market',
      id: counter,
      order: { revision: shop.revision, key: marketKey(shop.items.find(({ item }) => item.kind === kind)!.item) },
    };
  };
  /** Arms the first aboard with the second's gun. */
  const arming = (body: unknown): CrewOrder => {
    const { revision, crew: people, guns } = gearDesk(page(body), 'Mariner')!;
    return { desk: 'gear', order: { revision, id: people[0]!.id, gun: guns[1]!.id } };
  };
  return { ...made, id, token, save, arrive, crew, hiring, buying, arming };
}

test('a commander has a crew from their foundry on: their survivor aboard, and what their missions paid', async () => {
  const { crew, save, rows, clock } = await world({ ...file, pledge: null });
  assert.deepEqual((await crew()).body, { crew: null, refused: null, titles: recordAt(1), now: clock.now });
  assert.equal(await rows('crews'), 0);
  await save(file);
  const { crew: first } = (await crew()).body;
  const { faction, soldiers, squad, credits } = JSON.parse(first as string) as Roster;
  assert.deepEqual([faction, soldiers.length, squad.length, credits], ['Jovian', 1, 1, economy.start + 426]);
  assert.deepEqual(
    (await crew()).body,
    { crew: first, refused: null, titles: recordAt(1), now: clock.now },
    'read again as it was kept',
  );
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
  assert.equal(wallet(bought['crew']), wallet(first['crew']) - 300);
  assert.equal((JSON.parse(bought['crew'] as string) as Roster).market!.pouch, true);
});

test('two orders at once never spend the same Credits', async () => {
  const { crew, buying } = await world();
  const before = (await crew()).body['crew'];
  const answers = await Promise.all([crew(buying(before)), crew(buying(before))]);
  assert.equal(answers.filter(({ body }) => body['refused'] === null).length, 1);
  assert.equal(wallet((await crew()).body['crew']), wallet(before) - 300);
});

test('two concurrent Atelier purchases and two applications charge the account and paint its weapon only once', async () => {
  const { crew, deps, id, clock } = await world();
  const read = async () => JSON.parse((await crew()).body['crew'] as string) as Roster;
  const lead = (await read()).soldiers[0]!;
  const flight = sortie('shards', [sent(lead, { gun: lead.weapon })], { credits: 0, at: clock.now });
  const found = { alias: file.alias, credits: 0, alloy: 0, shards: 80, sortie: flight };
  assert.ok(await pay(deps.database, id, savedGame(0), JSON.stringify(found)));
  const before = await read();
  const open = () => ({ getItem: () => JSON.stringify(before), setItem: () => assert.fail() });
  const board = marketDesk(open, file.alias, 'atelier', clock.now);
  const tin = board.items.find(({ item }) => item.kind === 'skin' && isMovingSkin(item.id))!.item;
  assert.ok(tin.kind === 'skin');
  const submitTwice = async (request: CrewOrder) => {
    const answers = await Promise.all([crew(request), crew(request)]);
    assert.equal(answers.filter(({ body }) => body['refused'] === null).length, 1);
    assert.equal(answers.filter(({ body }) => /changed/.test(String(body['refused']))).length, 1);
  };
  await submitTwice({ desk: 'market', id: 'atelier', order: { key: marketKey(tin), revision: board.revision } });
  const bought = await read();
  assert.equal(bought.shards, 40);
  assert.equal(countCargo(bought, tin.id), 1);
  const order = { kind: 'skin', skin: tin.id, gun: lead.weapon, revision: boardOf(bought).revision } as const;
  await submitTwice({ desk: 'workshop', order });
  const painted = await read();
  assert.equal(painted.shards, 40);
  assert.equal(countCargo(painted, tin.id), 0);
  assert.equal(boardOf(painted).guns.find((gun) => gun.id === lead.weapon)?.weapon?.skin, tin.id);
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

test('the account refuses retired weapon-counter orders even with a valid Jovian confirmation', async () => {
  const { crew, clock } = await world({ ...file, haul: { bank: { credits: 2000 } } });
  const before = (await crew()).body['crew'] as string;
  const page = () => ({ getItem: () => before, setItem: () => assert.fail('no purchases during inspection') });
  const board = marketDesk(page, 'Mariner', 'Jovian', clock.now);
  const lot = board.items.find(({ item }) => item.kind === 'weapon')!;
  const order = { revision: board.revision, key: marketKey(lot.item) };
  for (const id of ['armory', 'black', 'convenience', 'tailor', 'vendor-2']) {
    const stale = await crew({ desk: 'market', id, order });
    assert.equal(stale.status, 400);
    assert.equal((await crew()).body['crew'], before);
  }
  const bought = (await crew({ desk: 'market', id: 'Jovian', order })).body;
  assert.equal(bought['refused'], null);
  assert.equal(wallet(bought['crew']), wallet(before) - lot.price);
  const after = JSON.parse(bought['crew'] as string) as Roster;
  assert.equal(after.guns.length, 2);
  assert.equal(after.guns[1]!.purchased, true);
  assert.deepEqual(after.market!.weapons, []);
});

test('a level of mastery is claimed aboard, outside the city, and paid for once', async () => {
  const { crew, clock, save } = await world();
  const first = (await crew()).body['crew'];
  clock.now += PLACE_MS + 1;
  const page = (body: unknown) => () => ({ getItem: () => body as string, setItem: () => undefined });
  const claim = (body: unknown): CrewOrder => {
    const { revision, guns } = gearDesk(page(body), 'Mariner')!;
    return { desk: 'mastery', order: { revision, variant: guns[0]!.variant } };
  };
  assert.match(String((await crew(claim(first))).body['refused']), /needs 1000 more XP/, 'the opening teaches none');
  await save({ ...file, haul: { bank: { credits: 426 + 1300 } } });
  const paid = (await crew()).body['crew'];
  const order = claim(paid);
  const { status, body } = await crew(order);
  assert.deepEqual([status, body['refused'], wallet(body['crew'])], [200, null, wallet(paid) - 100]);
  assert.deepEqual(gearDesk(page(body['crew']), 'Mariner')!.guns[0]!.mastery, { level: 1, xp: 300 });
  const again = (await crew(order)).body;
  assert.match(String(again['refused']), /changed/, 'the same one sent twice');
  assert.equal(again['crew'], body['crew']);
  assert.match(String((await crew(claim(body['crew']))).body['refused']), /needs 1700 more XP/);
});

test('gear is handed out aboard, outside the city, and never made', async () => {
  const { crew, hiring, arming, clock } = await world();
  const two = (await crew(hiring((await crew()).body['crew']))).body['crew'];
  clock.now += PLACE_MS;
  const { crew: armed, refused } = (await crew(arming(two))).body;
  assert.equal(refused, null);
  const carried = (body: unknown) => (JSON.parse(body as string) as Roster).soldiers.map(({ weapon }) => weapon);
  assert.deepEqual(carried(armed), carried(two).reverse());
  assert.equal(wallet(armed), wallet(two));
  const nothing = { desk: 'gear', order: { revision: '', id: 's1-1' } };
  assert.equal((await crew(nothing)).status, 400);
});

test('what became of those a mission took is settled once, and a drill is learned aboard, outside the city', async () => {
  const { crew, deps, id: account, clock } = await world();
  const page = (body: unknown) => () => ({ getItem: () => body as string, setItem: () => undefined });
  const [lead] = (JSON.parse((await crew()).body['crew'] as string) as Roster).soldiers;
  clock.now += PLACE_MS + 1;
  const { id, call, name } = lead!;
  const who = { id, call, name, status: 'carried', maxHp: 100, damage: 140, downs: 1, kills: 2, rescued: [] } as const;
  const sent = { ...who, lastStand: false, cause: 'fire', site: '' };
  const mission = Array.from({ length: 500 }, (_none, each) => `m${each}`).find(
    (each) => diagnose(sent, [], each, 0).outcome === 'injured',
  )!;
  const flown = sortie(mission, [sent], { at: clock.now, credits: 0 });
  const paid = { alias: file.alias, credits: 0, alloy: 0, shards: 0, sortie: flown };
  await pay(deps.database, account, savedGame(0), JSON.stringify(paid));
  const settled = (await crew()).body['crew'];
  const [bunk] = quarters(page(settled), 'Mariner')!.bunks;
  assert.deepEqual([bunk!.injury, bunk!.recoveryUntil], ['Burn', clock.now + HEALS]);
  assert.equal((await crew()).body['crew'], settled, 'read again, nothing more');
  assert.ok(bunk!.slots > 0);
  const { revision } = gearDesk(page(settled), 'Mariner')!;
  const order: CrewOrder = { desk: 'quarters', order: { kind: 'train', revision, id, drills: ['Movement'] } };
  const { status, body } = await crew(order);
  assert.deepEqual([status, body['refused']], [200, null]);
  assert.deepEqual(quarters(page(body['crew']), 'Mariner')!.bunks[0]!.drills, ['Movement']);
  assert.match(String((await crew(order)).body['refused']), /changed/, 'the same one sent twice');
  assert.equal((await crew({ desk: 'quarters', order: { ...order.order, drills: ['Rest'] } })).status, 400);
});

test('whoever is left behind loses the weapon they went with, though they were handed another meanwhile', async () => {
  const { crew, deps, id: account, clock } = await world();
  const page = (body: unknown) => () => ({ getItem: () => body as string, setItem: () => undefined });
  const now = async () => JSON.parse((await crew()).body['crew'] as string) as Roster;
  const flies = (id: string, how: Partial<Parameters<typeof sent>[1]>, more = {}) => {
    const flown = sortie(id, [sent(lead!, how)], { at: clock.now, credits: 0, ...more });
    const paid = { alias: 'Mariner', credits: 0, alloy: 0, shards: 0, sortie: flown };
    return pay(deps.database, account, savedGame(0), JSON.stringify(paid));
  };
  const [lead] = (await now()).soldiers;
  await flies('m0', {}, { weapon: 4 });
  const { guns } = await now();
  const found = guns.find((gun) => gun['standard'] === false)!.id;
  const hand = async (gun: string) => {
    const { revision } = gearDesk(page((await crew()).body['crew']), 'Mariner')!;
    const { body } = await crew({ desk: 'gear', order: { revision, id: lead!.id, gun } });
    assert.equal(body['refused'], null);
  };
  await hand(found);
  // The mission is under way as the console hands them the plain one again.
  await hand(lead!.weapon);
  await flies('m1', { status: 'left', gun: found });
  const { guns: kept, reports } = await now();
  assert.deepEqual([kept.some(({ id }) => id === found), reports[0]!.id], [false, 'm1']);
  assert.ok(!JSON.stringify(reports).includes(`"${found}"`), 'a report names no weapon by its id');
});

test('a crew that remembers two thousand fallen still settles its missions and hires', async () => {
  const { crew, deps, id: account, clock, hiring } = await world();
  const kept = JSON.parse((await crew()).body['crew'] as string) as Roster;
  const [lead] = kept.soldiers;
  const { id, call, name, faction, seed, rank } = lead!;
  const how = { status: 'carried', cause: 'a rifle' } as const;
  const mission = Array.from({ length: 500 }, (_none, each) => `m${each}`).find(
    (each) => diagnose(sent(lead!, how), [], each, 0).outcome === 'dead',
  )!;
  kept.memorial = Array.from({ length: 2000 }, (_none, each) => ({
    ...{ id: `f${each}`, call: `${call} ${each}`, name, faction, seed, rank, missions: 12, kills: 140, rescues: 3 },
    ...{ at: clock.now, mission: `00000000-0000-4000-8000-00000000${1000 + each}`, place: 'Cold Harbor, Tern' },
    ...{ cause: 'a rifle', survivors: [id, id, id], authors: [id], messages: [`${call} · We will hold your place.`] },
  }));
  const file = JSON.stringify(kept);
  assert.ok(file.length > 600_000, `${file.length} characters`);
  await deps.database.prepare('UPDATE crews SET body = ?1 WHERE account_id = ?2').bind(file, account).run();
  const flown = sortie(mission, [sent(lead!, how)], { at: clock.now });
  const paid = { alias: 'Mariner', credits: 100, alloy: 0, shards: 0, sortie: flown };
  await pay(deps.database, account, savedGame(0), JSON.stringify(paid));
  const { crew: settled, refused } = (await crew()).body;
  assert.equal(refused, null);
  const { memorial, reports, credits } = JSON.parse(settled as string) as Roster;
  assert.deepEqual([memorial.length, memorial[0]!.id, reports[0]!.id], [2001, id, mission]);
  const hired = (await crew(hiring(settled))).body;
  assert.deepEqual([hired['refused'], wallet(hired['crew'])], [null, credits - economy.hire]);
});

test("a crew goes with its commander, whose slot's next one starts with none of it", async () => {
  const { ask, token, crew, save, rows, hiring, clock } = await world();
  await save(file, 1);
  const other = (await crew(undefined, 1)).body['crew'];
  await crew(hiring((await crew()).body['crew']));
  assert.equal(await rows('crews'), 2);
  await ask('POST', '/v1/commanders/delete', { token, body: { slot: 0 } });
  assert.equal(await rows('crews'), 1);
  assert.deepEqual((await crew()).body, { crew: null, refused: null, titles: recordAt(1), now: clock.now });
  assert.equal((await crew(undefined, 1)).body['crew'], other);
  await save(file);
  assert.equal(wallet((await crew()).body['crew']), economy.start + 426);
});

test('an outfit the crew bought is its commander’s to wear as their save loads, beside any they had', async () => {
  const { deps, id, crew, buying, save, clock, tripsOf } = await world();
  const load = async (saved: CommanderFile) => {
    await save(saved);
    return (await loadSave(deps.database, id, savedGame(0), clock.now))!;
  };
  assert.equal(await load(file), JSON.stringify(file), 'nothing bought, nothing changed');
  const poor = (await crew(buying((await crew()).body['crew'], 'outfit'))).body;
  assert.match(poor['refused'] as string, /enough Shards/);
  const other = sent({ id: 'other-0', call: 'Vale', name: 'Ivo Moss' });
  const found = { alias: file.alias, credits: 0, alloy: 0, shards: 80, sortie: sortie('m1', [other]) };
  await pay(deps.database, id, savedGame(0), JSON.stringify(found));
  const bought = (await crew(buying((await crew()).body['crew'], 'outfit'))).body;
  assert.equal(bought['refused'], null);
  const [outfit] = (JSON.parse(bought['crew'] as string) as Roster).market!.outfits;
  const opened = JSON.parse(await load(file)) as CommanderFile;
  assert.deepEqual(opened, { ...file, wardrobe: { headset: 0, outfit: 1 << outfit! } });
  assert.deepEqual(JSON.parse(await load(opened)), opened, 'the same once the room has kept it');
  const had = { ...file, wardrobe: { headset: 4, outfit: 1 } };
  assert.deepEqual(JSON.parse(await load(had)), { ...file, wardrobe: { headset: 4, outfit: 1 | (1 << outfit!) } });
  const read = await tripsOf(() => loadSave(deps.database, id, savedGame(0), clock.now));
  assert.equal(read.length, 1, 'the player waits on the database once');
});

test('only the commander slot actually in Sol Court can purchase, pin, refresh or hire', async () => {
  const { crew, save, buying, hiring, deps, id, clock } = await world();
  // Identical saves can have identical revisions and applicants across different commander slots.
  await save(file, 1);
  const read = async (slot: number) => (await crew(undefined, slot)).body['crew'] as string;
  const first = await read(0);
  const other = await read(1);
  const order = hiring(other);
  assert.ok(order.desk === 'recruit' && order.action.kind === 'hire');
  const { id: candidate, revision } = order.action;
  const pin = { desk: 'recruit', faction: 'Jovian', action: { kind: 'pin', id: candidate, revision } };
  const refresh = { desk: 'recruit', faction: 'Jovian', action: { kind: 'refresh', revision } };
  for (const request of [buying(other), pin, refresh, order]) {
    assert.equal((await crew(request, 1)).status, 409);
    assert.equal(await read(1), other);
  }
  await stay(deps.database, 0, [{ account: id, network: 'home', slot: 1 }], [id], clock.now);
  assert.equal((await crew(buying(first), 0)).status, 409, 'changing slot in the same room ends the old authorization');
  assert.equal(await read(0), first);
  const granted = await crew(refresh, 1);
  assert.equal(granted.body['refused'], null);
  const current = await read(1);
  assert.equal(current, granted.body['crew']);
  assert.match(String((await crew(refresh, 1)).body['refused']), /changed/);
  const bought = await crew(buying(current), 1);
  assert.equal(bought.body['refused'], null);
  assert.equal(wallet(await read(1)), wallet(other) - 300);
  assert.equal(await read(0), first);
});

test('changing commander slots between a counter read and commit cancels that transaction', async () => {
  const {
    crew,
    buying,
    deps: { database },
    id,
    clock,
  } = await world();
  const before = (await crew()).body['crew'];
  const pending = crewOf(database, id, 0, clock.now, buying(before));
  await stay(database, 0, [{ account: id, network: 'home', slot: 1 }], [id], clock.now);
  assert.ok((await pending).refused);
  assert.equal((await crew()).body['crew'], before);
});

test('a pending purchase cannot recreate deleted crew data on the replacement save', async () => {
  const {
    crew,
    buying,
    deps: { database },
    id,
    clock,
    save,
  } = await world();
  const before = (await crew()).body['crew'];
  const pending = crewOf(database, id, 0, clock.now, buying(before));
  const deleted = deleteSave(database, id, savedGame(0));
  const fresh = save({ ...file, alias: 'Kite', intro: { seed: 111 } });
  await Promise.all([deleted, fresh]);
  assert.ok((await pending).refused);
  const next = JSON.parse((await crew()).body['crew'] as string) as Roster;
  assert.equal(next.commander, 'Kite');
  assert.equal(next.credits, wallet(before));
  assert.equal(next.market, undefined);
});

test('deleting a commander ends its counter access, leaving other slots alone', async () => {
  const {
    crew,
    buying,
    deps: { database },
    id,
    save,
    clock,
  } = await world();
  await save(file, 1);
  await deleteSave(database, id, savedGame(1));
  const before = (await crew()).body['crew'];
  assert.equal((await crew(buying(before))).status, 200);
  await deleteSave(database, id, savedGame(0));
  await save({ ...file, intro: { seed: 111 } });
  const after = (await crew()).body['crew'];
  assert.equal((await crew(buying(after))).status, 409);
  const here = [{ account: id, network: 'home', slot: 0 }];
  await stay(database, 0, here, [], clock.now);
  assert.equal((await crew(buying(after))).status, 409, 'a heartbeat from the old session grants nothing');
  await stay(database, 0, here, [id], clock.now);
  assert.equal((await crew(buying(after))).status, 200);
});

test('a weapon loss committed while a fitting order waits prevents recovery of the lost part', async () => {
  const {
    crew,
    deps: { database },
    id,
    clock,
  } = await world();
  const before = JSON.parse((await crew()).body['crew'] as string) as Roster;
  const lead = before.soldiers[0]!;
  const gun = lead.weapon;
  const fitting = { item: 'laser', tier: 4 };
  before.guns[0]!.attachments = { under: fitting };
  await database.prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1').bind(id, JSON.stringify(before)).run();
  const revision = boardOf(before).revision;
  const lost = sortie('missing', [sent(lead, { status: 'left', gun, shots: 1 })], { at: clock.now, credits: 0 });
  const loss = pay(database, id, savedGame(0), JSON.stringify({ alias: file.alias, credits: 0, sortie: lost }));
  const waiting = crewOf(database, id, 0, clock.now, {
    desk: 'workshop',
    order: { revision, kind: 'remove', slot: 'under', gun },
  });
  assert.ok(await loss);
  assert.ok((await waiting).refused);
  const after = JSON.parse((await crew()).body['crew'] as string) as Roster;
  assert.equal(after.reports[0]!.id, lost.id);
  assert.ok(!after.guns.some(({ id }) => id === gun));
  assert.equal(countCargo(after, 'laser', 4), 0);
});

test('the accounts settle extracted cargo and enforce desk ownership, materials, stale revisions and the XP gate', async () => {
  const { crew, deps, id: account } = await world();
  const page = (body: unknown) =>
    gearDesk(() => ({ getItem: () => body as string, setItem: () => assert.fail() }), 'Mariner')!;
  const before = page((await crew()).body['crew']);
  const [lead] = before.crew,
    { id } = lead!;
  const pack = {
    id,
    deployed: [],
    items: [
      { id: 'field-f', kind: 'frag', x: 2, y: 1, tier: 0, count: 3 },
      { id: 'field-m', kind: 'material', x: 3, y: 1, tier: 0, count: 5 },
    ] as const,
  };
  const went = sent(lead!, { gun: before.guns[0]!.id, shots: 1 });
  const flight = sortie('m1', [went], { credits: 1200, cargo: [pack] });
  const receipt = JSON.stringify({ alias: file.alias, credits: 1200, alloy: 8, shards: 0, sortie: flight });
  for (let retry = 0; retry < 2; retry++) assert.ok(await pay(deps.database, account, savedGame(0), receipt));
  const aboard = page((await crew()).body['crew']);
  const [item] = aboard.storage[id]!.items;
  assert.ok(item);
  const serial = aboard.guns[0]!.id;
  const order = (revision: string, cargo: unknown) => ({ desk: 'gear', order: { id, revision, cargo } });
  const upgrade = (revision: string) => ({ desk: 'workshop', order: { revision, kind: 'upgrade', gun: serial } });
  assert.equal(aboard.cargo.find((stack) => stack.item === 'material')?.count, 5);
  assert.match(String((await crew(upgrade(aboard.revision))).body['refused']), /Not enough in vessel storage/);
  const scrap = order(aboard.revision, { action: 'dismantle', from: id, item: item.id, count: 9999, tier: 4 });
  const paid = page((await crew(scrap)).body['crew']);
  const held = (board: typeof paid) => board.cargo.find((stack) => stack.item === 'material')?.count;
  assert.equal(held(paid), 8);
  assert.match(String((await crew(scrap)).body['refused']), /changed/);
  const after = page((await crew(upgrade(paid.revision))).body['crew']);
  assert.deepEqual([held(after), after.guns[0]!.weapon!.level, after.guns[0]!.weapon!.xp], [undefined, 2, 201]);
  assert.match(String((await crew(upgrade(after.revision))).body['refused']), /not ready/);
  assert.deepEqual(page((await crew()).body['crew']), after);
});

test('a stored crew and a paid but unsettled pack from the old grid load together once', async () => {
  const {
    crew,
    id,
    deps: { database },
  } = await world();
  const saved = JSON.parse((await crew()).body['crew'] as string) as Roster;
  const lead = saved.soldiers[0]!;
  saved.itemSerial = 3;
  saved.goods = [
    { id: 'i1', kind: 'relic', where: lead.id, x: 0, y: 0, count: 1, tier: 0, locked: true },
    { id: 'i2', kind: 'coil', where: lead.id, x: 1, y: 0, count: 1, tier: 0 },
    { id: 'i3', kind: 'grip', where: lead.id, x: 2, y: 0, count: 6, tier: 3 },
  ];
  await database.prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1').bind(id, JSON.stringify(saved)).run();
  const paid = sortie('old-haul', [sent(lead)], {
    credits: 0,
    cargo: [
      {
        id: lead.id,
        deployed: [],
        items: [
          { id: 'field-g', kind: 'core', x: 0, y: 0, tier: 0, count: 2 },
          { id: 'field-f', kind: 'frag', x: 1, y: 0, tier: 1, count: 8, locked: true },
        ],
      },
    ],
  });
  await database
    .prepare('INSERT INTO earnings (account_id, game, body) VALUES (?1, ?2, ?3)')
    .bind(id, savedGame(0), JSON.stringify({ credits: 0, alloy: 0, shards: 0, sorties: [paid] }))
    .run();
  const { body } = await crew();
  assert.equal(body['refused'], null);
  const result = JSON.parse(body['crew'] as string) as Roster;
  const grids = boardOf(result).storage;
  assert.equal(result.settledFlight, 'old-haul');
  assert.equal(grids[lead.id]!.items.find((item) => item.id === 'i1')!.locked, true);
  assert.equal(grids[lead.id]!.items.find((item) => item.id === 'i2')!.x, 1);
  assert.equal(countCargo(result, 'grip', 3), 6);
  assert.equal(countCargo(result, 'core'), 2);
  const returned = grids['vessel']!.items.find((item) => item.kind === 'frag')!;
  assert.deepEqual([returned.count, returned.tier, returned.locked], [8, 1, true]);
  assert.equal((await crew()).body['crew'], body['crew']);
});

test('the account settles field loot, faction delivery, crate, promotion and a fitted armor upgrade once', async () => {
  const { crew, clock, deps, id: account } = await world({ ...file, soldierServicePoints: 53 });
  const read = async () => (await crew()).body['crew'] as string;
  const roster = (body: string) => JSON.parse(body) as Roster;
  const desk = (body: string) =>
    marketDesk(
      () => ({ getItem: () => body, setItem: () => assert.fail('read only') }),
      file.alias,
      'Jovian',
      clock.now,
    );
  const request = (body: string, key: string) => ({
    desk: 'market',
    id: 'Jovian',
    order: { key, revision: desk(body).revision },
  });
  const transact = async (order: unknown) => {
    const { status, body } = await crew(order);
    assert.equal(status, 200);
    assert.equal(body['refused'], null);
    assert.equal(await read(), body['crew']);
    return body['crew'] as string;
  };
  const initial = await read();
  const task = desk(initial).tasks![1]!;
  const lead = roster(initial).soldiers[0]!;
  const { id } = lead;
  const offer = desk(initial).items.find(({ level, item }) => level === 2 && item.kind === 'protection')!;
  assert.ok(offer.item.kind === 'protection');
  const buy = marketKey(offer.item);
  const cost = protectionCost(offer.item.tier)!;
  const where = protectionSlot(offer.item.id) + '-' + id;
  assert.match(String((await crew(request(initial, buy))).body['refused']), /level 2/);
  assert.match(String((await crew(request(initial, task.key))).body['refused']), /Not enough/);
  const pack = {
    id,
    deployed: [],
    items: [
      { id: 'field-request', kind: task.item, x: 0, y: 0, tier: task.tier, count: task.count },
      { id: 'field-metal', kind: cost.item, x: 3, y: 0, tier: 0, count: cost.count },
    ],
  };
  const flight = sortie('supply-run', [sent(lead, { gun: lead.weapon, shots: 0 })], {
    credits: 0,
    at: clock.now,
    cargo: [pack],
  });
  const receipt = JSON.stringify({ alias: file.alias, credits: 0, alloy: 0, shards: 0, sortie: flight });
  assert.ok(await pay(deps.database, account, savedGame(0), receipt));
  const supplied = await read();
  assert.equal(desk(supplied).tasks![1]!.held, task.count);
  assert.match(String((await crew(request(initial, task.key))).body['refused']), /changed/);
  const deliver = request(supplied, task.key);
  const races = await Promise.all([crew(deliver), crew(deliver)]);
  assert.equal(races.filter(({ body }) => body['refused'] === null).length, 1);
  const delivered = await read();
  assert.equal(desk(delivered).standing!.level, 2);
  assert.equal(desk(delivered).crates, 1);
  assert.equal(countCargo(roster(delivered), task.item), 0);
  assert.match(String((await crew(request(delivered, task.key))).body['refused']), /already complete/);
  const open = request(delivered, 'open');
  const opened = await transact(open);
  for (const { item, tier, count } of desk(delivered).contents!) {
    assert.equal(countCargo(roster(opened), item, tier) - countCargo(roster(delivered), item, tier), count);
  }
  assert.match(String((await crew(open)).body['refused']), /changed/);
  const grant = request(opened, 'badge/' + id);
  const honored = await transact(grant);
  const soldier = roster(honored).soldiers[0]!;
  assert.deepEqual([soldier.rank, soldier.points], ['Sergeant', roster(opened).soldiers[0]!.points + badgeXP]);
  assert.equal(desk(honored).badges, 0);
  assert.equal(desk(honored).crates, 0);
  assert.match(String((await crew(grant)).body['refused']), /changed/);
  const purchased = await transact(request(honored, buy));
  assert.equal(wallet(purchased), wallet(honored) - offer.price);
  const piece = roster(purchased).goods!.find(
    (one) => one.kind === offer.item.id && !roster(honored).goods?.some((old) => old.id === one.id),
  )!;
  const dress = (body: string, protection: string) => ({
    desk: 'gear',
    order: { id, protection, item: piece.id, revision: boardOf(roster(body)).revision },
  });
  const equipped = await transact(dress(purchased, 'equip'));
  assert.match(String((await crew(request(equipped, 'sale/' + piece.id))).body['refused']), /available/);
  const upgrade = dress(equipped, 'upgrade');
  const fixed = await transact(upgrade);
  assert.equal(boardOf(roster(fixed)).storage[where]!.items[0]!.plus, 1);
  assert.equal(countCargo(roster(equipped), cost.item) - countCargo(roster(fixed), cost.item), cost.count);
  assert.deepEqual(roster(fixed).guns, roster(honored).guns);
  assert.match(String((await crew(upgrade)).body['refused']), /changed/);
  assert.equal(await read(), fixed);
});

test('concurrent partial sales pay once and replaying the mission cannot restore the sold quantity', async () => {
  const { crew, clock, deps, id } = await world();
  const read = async () => (await crew()).body['crew'] as string;
  const roster = (body: string) => JSON.parse(body) as Roster;
  const initial = await read();
  const lead = roster(initial).soldiers[0]!;
  const flight = sortie('salvage', [sent(lead, { gun: lead.weapon, shots: 0 })], {
    credits: 15,
    at: clock.now,
    cargo: [
      {
        id: lead.id,
        deployed: [],
        items: [{ id: 'field-salvage', kind: 'wire', x: 0, y: 0, tier: 0, count: 3 }],
      },
    ],
  });
  const receipt = JSON.stringify({ alias: file.alias, credits: 15, alloy: 0, shards: 5, sortie: flight });
  assert.ok(await pay(deps.database, id, savedGame(0), receipt));
  const supplied = await read();
  const before = roster(supplied);
  assert.equal(countCargo(before, 'wire'), 3);
  const desk = marketDesk(
    () => ({ getItem: () => supplied, setItem: () => assert.fail('read only') }),
    file.alias,
    'Dorset',
    clock.now,
  );
  const sale = desk.items.find(({ item }) => item.kind === 'sale' && item.id === 'wire')!.item;
  assert.ok(sale.kind === 'sale');
  const order = { desk: 'market', id: 'Dorset', order: { revision: desk.revision, key: marketKey(sale), quantity: 2 } };
  const offers = await Promise.all([crew(order), crew(order)]);
  assert.equal(offers.filter(({ body }) => body['refused'] === null).length, 1);
  const sold = await read();
  const after = roster(sold);
  assert.equal(after.credits, before.credits + sale.credits * 2);
  assert.equal(after.shards, before.shards);
  assert.equal(countCargo(after, 'wire'), 1);
  assert.match(String((await crew(order)).body['refused']), /changed/);
  await pay(deps.database, id, savedGame(0), receipt);
  assert.equal(await read(), sold);
});

test('only Shard Atelier takes the exact current vessel seat, including the checkout write', async () => {
  const { deps, id, crew, buying, hiring, clock } = await world();
  await deps.database.prepare('DELETE FROM places WHERE account_id=?1').bind(id).run();
  const credit = {
    alias: file.alias,
    credits: 0,
    alloy: 0,
    shards: 80,
    sortie: sortie('s1', [sent({ id: 'other-0', call: 'Vale', name: 'Ivo Moss' })]),
  };
  await pay(deps.database, id, savedGame(0), JSON.stringify(credit));
  const saved = (await crew()).body['crew'];
  const order = buying(saved, 'outfit');
  assert.equal((await crew(order)).status, 409);
  await deps.database
    .prepare(
      `INSERT INTO orbits (account_id,ship,planet,copy,place,callsign,vessel,livery,slot,until)
 VALUES (?1,?1,'Raum',0,0,'Mariner','Iron Vow',0,1,?2)`,
    )
    .bind(id, clock.now + 100000)
    .run();
  assert.equal((await crew(order)).status, 409);
  await deps.database.prepare('UPDATE orbits SET slot=0 WHERE account_id=?1').bind(id).run();
  assert.equal((await crew(hiring(saved))).status, 409);
  assert.equal((await crew(buying(saved))).status, 409);
  // The previous slot can still have a fresh orbit lease as its owner lands
  // in the Court with a different commander. Both checkout gates must agree.
  const pending = crewOf(deps.database, id, 0, clock.now, order);
  await stay(deps.database, 0, [{ account: id, network: 'home', slot: 1 }], [id], clock.now);
  assert.ok((await pending).refused);
  assert.equal((await crew(order)).status, 409);
  assert.equal((await crew()).body['crew'], saved);
  await stay(deps.database, 0, [], [], clock.now);
  const bought = await crew(order);
  assert.equal(bought.body['refused'], null);
  assert.equal((JSON.parse(bought.body['crew'] as string) as Roster).market?.outfits.length, 1);
  clock.now += 110000;
  assert.equal((await crew(order)).status, 409);
});
