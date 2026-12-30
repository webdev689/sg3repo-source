import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CargoSlot } from '../../shared/cargo.ts';
import { minute, now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import { boardOf } from '../../shared/crew/gearDesk.ts';
import { storeGun, type Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { countCargo } from '../../shared/crew/cargo.ts';
import { rollFind } from '../../shared/crew/weaponFind.ts';
import { currencyStackLimit } from '../../shared/loot.ts';
import type { Deeds, TitleRecord } from '../../shared/crew/titleTasks.ts';
import { payOf, type Paid } from '../rooms/missionPay.ts';
import { accounts } from './accountsForTests.ts';
import { crewOf } from './crews.ts';
import { type Earnings, pay } from './earnings.ts';
import { deleteSave, keepSave, loadSave } from './saves.ts';

const game = savedGame(0);
const file = {
  ...{ alias: 'Mariner', pledge: 'Jovian', intro: { seed: 9 } },
  haul: { bank: { credits: 426, alloy: 6, medkit: [1, 0, 0, 0, 0] }, field: { credits: 1 } },
};
interface Row {
  readonly body: string;
}
/** What a mission paid, as a room from before it said whose intro or when says it. */
const mission = (id: string, more: Partial<Paid> = {}) => ({
  ...{ alias: 'Mariner', credits: 100, alloy: 10, shards: 20 },
  sortie: sortie(id, [sent({ id: 'other-0', call: 'Vale', name: 'Ivo Moss' })]),
  ...more,
});

/** What a pack may bring home for the workshop, and a gun found lying there. */
const goods = [
  { id: 'field-l0-alloy0-0', kind: 'material', tier: 0, count: 5, x: 0, y: 2 },
  { id: 'field-l0-weapon0-0', kind: 'grip', tier: 2, count: 1, x: 1, y: 2 },
] as const;
const gunIn = (crew: Roster, level: number) => {
  const { variant, tier, weapon } = rollFind(crew, 'field-w0', level);
  return { id: 'field-w0', kind: 'weapon', count: 1, x: 0, y: 0, variant, tier, weapon } as const;
};
const packOf = ({ id, weapon }: Roster['soldiers'][number], items: readonly CargoSlot[]) => ({
  ...{ id, equipped: weapon, deployed: [], items },
});

async function world() {
  const made = accounts(),
    { database } = made.deps;
  made.clock.now = now;
  const token = await made.guest();
  const { id } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = (body: object) => keepSave(database, id, game, JSON.stringify(body), now, true);
  /** Another commander in the slot, once the one who had it is deleted. */
  const replace = async (body: object) => {
    await deleteSave(database, id, game);
    assert.ok(await save(body));
  };
  await save(file);
  const read = async () =>
    JSON.parse((await loadSave(database, id, game, now))!) as {
      haul: { bank: object; paid?: number[]; field: object };
    };
  const crew = async () => JSON.parse((await crewOf(database, id, 0, now)).crew!) as Roster;
  return {
    ...made,
    database,
    token,
    id,
    save,
    replace,
    read,
    crew,
    pays: (paid: unknown) => pay(database, id, game, JSON.stringify(paid)),
  };
}

test('what a mission paid is in the file and the crew the next time each is read, once', async () => {
  const { pays, read, crew, save } = await world();
  const before = await crew(),
    flown = { ...mission('m1'), sortie: sortie('m1', [sent(before.soldiers[0]!, { kills: 4 })]) };
  assert.equal((await read()).haul.paid, undefined);
  assert.equal(await pays(flown), true);
  assert.equal(await pays(flown), true, 'the room asks again where it heard no answer');
  const paid = await read();
  assert.deepEqual(paid.haul, {
    bank: { ...file.haul.bank, credits: 526, alloy: 16 },
    paid: [100, 10],
    field: file.haul.field,
  });
  const after = await crew();
  assert.deepEqual([after.credits, after.shards, after.reports.length], [before.credits + 100, 20, 1]);
  assert.deepEqual([after.soldiers[0]!.kills, await crew()], [before.soldiers[0]!.kills + 4, after]);
  // The room of their own vessel, which had their file from before, keeps it again over the one just read.
  await save(file);
  assert.deepEqual((await read()).haul.bank, paid.haul.bank);
  // And one that had what was paid, and spent some of the Alloy.
  await save({ ...file, haul: { ...paid.haul, bank: { ...paid.haul.bank, alloy: 4 } } });
  assert.equal(await pays(mission('m2', { credits: 25, alloy: 0, shards: 0 })), true);
  assert.deepEqual((await read()).haul.bank, { ...file.haul.bank, credits: 551, alloy: 4 });
  assert.equal((await crew()).credits, before.credits + 125);
});

test('full field stacks and the stipend cross the old wallet limit once, including a retry and a stale save', async () => {
  const { pays, read, crew, save } = await world();
  const before = await crew();
  const lead = before.soldiers[0]!;
  const items = [
    { id: 'field-kill', kind: 'credits', tier: 0, count: currencyStackLimit, x: 0, y: 0 },
    { id: 'field-safe', kind: 'credits', tier: 0, count: 7, x: 1, y: 0 },
  ] as const;
  const credits = currencyStackLimit + 7 + 100;
  const alloy = currencyStackLimit * 2;
  const shards = currencyStackLimit + 1;
  const result = sortie('rich', [sent(lead, { gun: lead.weapon, shots: 1 })], {
    credits,
    cargo: [packOf(lead, items)],
  });
  const receipt = mission(result.id, { credits, alloy, shards, sortie: result });
  assert.ok(await pays(receipt));
  assert.ok(await pays(receipt));
  const bank = { ...file.haul.bank, credits: file.haul.bank.credits + credits, alloy: file.haul.bank.alloy + alloy };
  assert.deepEqual((await read()).haul.bank, bank);
  const settled = await crew();
  assert.deepEqual([settled.credits, settled.shards], [before.credits + credits, shards]);
  assert.equal(settled.guns[0]!.xp, 19000);
  assert.equal(settled.soldiers[0]!.points, lead.points + 2);
  assert.equal(settled.reports[0]!.credits, credits);
  assert.ok(await save(file));
  assert.deepEqual((await read()).haul.bank, bank);
  assert.deepEqual(await crew(), settled);
  assert.ok(await pays(mission('one-more', { credits: 1, alloy: 1, shards: 1 })));
  assert.deepEqual((await read()).haul.paid, [credits + 1, alloy + 1]);
  const next = await crew();
  assert.deepEqual([next.credits, next.shards], [settled.credits + 1, shards + 1]);
});

test('a payout that cannot fit the exact JSON range never consumes its receipt', async () => {
  const { pays, read, save, rows } = await world();
  const credits = Number.MAX_SAFE_INTEGER;
  const bank = { ...file.haul.bank, credits: credits - 99, medkit: [] };
  assert.ok(await save({ ...file, haul: { bank } }));
  const receipt = mission('at-limit');
  await assert.rejects(pays(receipt), /full/);
  assert.equal(await rows('earnings'), 0);
  assert.deepEqual((await read()).haul.bank, bank);
  assert.ok(await save({ ...file, haul: { bank: { ...bank, credits: credits - 100 } } }));
  assert.ok(await pays(receipt));
  assert.deepEqual((await read()).haul.bank, { ...bank, credits, alloy: bank.alloy + 10 });
});

test('Shards spent from the crew are not found again', async () => {
  const { pays, crew, database, id } = await world();
  await pays(mission('m1'));
  const had = await crew();
  const spent = JSON.stringify({ ...had, shards: 5 });
  await database.prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1').bind(id, spent).run();
  assert.equal((await crew()).shards, 5);
  await pays(mission('m2', { shards: 10 }));
  assert.equal((await crew()).shards, 15);
});

test('two rooms that pay one commander at once both do, and nobody is paid who is gone or for no mission', async () => {
  const { pays, read, database, id, rows } = await world();
  assert.deepEqual(await Promise.all([pays(mission('m1')), pays(mission('m2'))]), [true, true]);
  assert.deepEqual((await read()).haul.paid, [200, 20]);
  for (const odd of [{}, { credits: 50 }, { ...mission('m3'), sortie: { id: 'm3' } }])
    assert.equal(await pays(odd), false);
  assert.equal(await pays(mission('m4', { credits: -5, alloy: 0.5, shards: 2 ** 40 })), true, 'read as nothing owed');
  assert.deepEqual((await read()).haul.paid, [200, 20]);
  assert.equal(await pays(mission('m4', { alias: 'Quill' })), false, 'who had the slot before is not who has it now');
  await deleteSave(database, id, game);
  assert.equal(await rows('earnings'), 0, 'what they were paid goes with them');
  assert.equal(await pays(mission('m5')), false);
});

test('what a mission paid is no other commander’s, though they have the slot and the callsign now', async () => {
  const { pays, read, crew, replace } = await world();
  assert.equal(await pays(mission('m1', { seed: 9 })), true);
  for (const next of [
    { ...file, intro: { seed: 99 } },
    { alias: 'Mariner', save: 'cell' },
  ]) {
    await replace(next);
    assert.equal(await pays(mission('m2', { seed: 9 })), false);
    assert.deepEqual((await read()).haul, 'haul' in next ? file.haul : undefined);
  }
  assert.equal(await pays(mission('m2', { seed: null })), true, 'one with no intro is still who they were');
  await replace({ ...file, intro: { seed: '9' } });
  assert.equal(await pays(mission('m2b', { seed: null })), true, 'nor is a seed that is no number one');
  await replace({ ...file, intro: { seed: 99 } });
  assert.equal(await pays(mission('m3', { seed: null })), false);
  assert.equal(await pays(mission('m3')), true, 'a room from before says no seed');
  assert.equal((await crew()).shards, 20, 'what they flew themselves, and nothing of those before them');
});

/** When a mission was flown, in minutes from `now`. */
const flownFor = (began: number, until: number) => ({ began: now + began * minute, until: now + until * minute });

test('missions flown at once pay the most any of them does, however many there are', async () => {
  const { pays, crew, database, id } = await world();
  const { credits: before } = await crew();
  const armed = (each: string, more: Partial<Paid>) => {
    const flown = mission(each, more);
    return { ...flown, sortie: { ...flown.sortie, credits: flown.credits, weapon: 4 } };
  };
  const paid = async () => {
    const row = await database.prepare('SELECT body FROM earnings WHERE account_id = ?1').bind(id).first<Row>();
    const { credits, alloy, shards, sorties } = JSON.parse(row!.body) as Earnings;
    return { sums: [credits, alloy, shards], last: sorties.at(-1)! };
  };
  assert.equal(await pays(armed('m0', flownFor(0, 10))), true);
  assert.deepEqual([(await paid()).sums, (await paid()).last.weapon], [[100, 10, 20], 4]);
  assert.equal(await pays(armed('m1', { ...flownFor(4, 16), credits: 140, alloy: 8 })), true);
  const { sums, last } = await paid();
  assert.deepEqual([sums, last.id, last.credits, last.weapon], [[140, 10, 20], 'm1', 40, undefined]);
  for (let each = 2; each < 12; each++) await pays(armed(`m${each}`, flownFor(1, 9)));
  assert.deepEqual((await paid()).sums, [140, 10, 20]);
  assert.equal((await crew()).credits, before + 140);
  assert.equal(await pays(armed('next', flownFor(16, 25))), true);
  assert.deepEqual((await paid()).sums, [240, 20, 40], 'and the one after them is paid in full');
});

test('missions flown one after another are all paid in full, whichever the accounts hear of first', async () => {
  for (const order of [
    [0, 1, 2],
    [2, 1, 0],
  ]) {
    const { pays, read, crew } = await world();
    // The first two rooms' clocks are half a minute apart.
    const all = [flownFor(0, 10.5), flownFor(10, 20), flownFor(20, 30)];
    for (const each of order) await pays(mission(`m${each}`, all[each]));
    assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[300, 30], 60]);
  }
});

test('a mission nobody came back to costs the next one nothing, and one that does not say when is paid', async () => {
  const waited = mission('solo', { ...flownFor(0, 4), credits: 0, alloy: 0 });
  // It was let go long after its commander went down with their Company.
  const company = mission('company', flownFor(5, 20));
  for (const order of [
    [waited, company],
    [company, waited],
  ]) {
    const { pays, read, crew } = await world();
    for (const each of order) await pays(each);
    assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[100, 10], 40]);
    await pays(mission('m3'));
    await pays(mission('m4', { began: now + 9 * minute, until: now }));
    assert.deepEqual((await read()).haul.paid, [300, 30]);
  }
});

test('one left open elsewhere, which earned no Credits, takes none from the mission they flew', async () => {
  const { pays, read, crew } = await world();
  await pays(mission('idle', { ...flownFor(0, 30), credits: 0, alloy: 0 }));
  await pays(mission('flown', flownFor(5, 25)));
  assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[100, 10], 20], 'the Shards once');
});

test('a pay that others keep getting in before is one the room asks for again', async () => {
  const { pays, read } = await world();
  let owed = Array.from({ length: 9 }, (_none, each) => mission(`m${each}`));
  let turns = 0;
  for (; owed.length; turns++) {
    const how = await Promise.allSettled(owed.map(pays));
    owed = owed.filter((_paid, each) => how[each]!.status === 'rejected');
  }
  assert.ok(turns > 1, 'some were refused for now');
  assert.deepEqual((await read()).haul.paid, [900, 90]);
});

test('a commander from before there was a haul is paid as any other', async () => {
  const { pays, read, replace } = await world();
  await replace({ alias: 'Mariner', pledge: 'Jovian' });
  await pays(mission('m1'));
  assert.deepEqual((await read()).haul, { bank: { credits: 100, alloy: 10 }, paid: [100, 10] });
});

test('a room’s packs and primary fire reach the account once after reconnect, including a late room retry', async () => {
  const { pays, crew } = await world();
  const before = await crew();
  const lead = before.soldiers[0]!;
  const planned = {
    at: 'kestrel/high-kite',
    kind: 'open',
    level: 1,
    drop: null,
    day: 20_000,
    won: 0,
    cause: null,
  } as const;
  const team = [{ id: lead.id, call: lead.call, name: lead.name, held: lead.weapon, seat: 0 }];
  const first = [gunIn(before, 1), ...goods];
  const flight = (n: number, starts = 3 * n, level: 1 | 4 = 1) => {
    const result = {
      primary: true,
      won: true,
      alloy: 2,
      shards: 0,
      cargo: [{ deployed: [], items: n ? [] : first }],
      team: [
        {
          status: 'standing',
          maxHp: 100,
          damage: 0,
          downs: 0,
          kills: 0,
          lastStand: false,
          cause: '',
          rescued: [],
          shots: 20,
        },
      ] as const,
    };
    const went = { alias: file.alias, seed: 9, ...flownFor(starts, starts + 2) };
    return payOf(
      { planned: { ...planned, level }, team, result, ended: true },
      { seat: 0, there: true, went },
      { id: 'field' + n, at: went.until },
    );
  };
  for (let i = 0; i < 5; i++) assert.equal(await pays(flight(i)), true);
  assert.equal(await pays(flight(0)), true);
  const home = await crew();
  assert.equal(home.credits, before.credits + 500);
  assert.equal(home.guns.length, before.guns.length + 1);
  assert.equal(home.guns[0]!.xp, 600);
  assert.equal(home.reports.length, 5);
  assert.deepEqual(home.reports.at(-1)!.loot, [
    { item: 'material', tier: 0, count: 5 },
    { item: 'grip', tier: 2, count: 1 },
  ]);
  assert.deepEqual([countCargo(home, 'material'), countCargo(home, 'grip', 2)], [5, 1]);
  assert.deepEqual(await crew(), home);
  const again = flight(0);
  assert.equal(await pays({ ...again, sortie: { ...again.sortie, id: 'overlap' } }), true);
  const checked = await crew();
  assert.equal(checked.guns[0]!.xp, 600);
  assert.deepEqual(checked.goods, home.goods);
  assert.equal(checked.guns.length, home.guns.length);
  for (let i = 5; i < 10; i++) assert.equal(await pays(flight(i)), true);
  const capped = await crew();
  assert.deepEqual([capped.guns[0]!.level, capped.guns[0]!.xp], [1, 1200], 'nothing past the full bar is lost');
  await pays(flight(10, 30, 4));
  assert.equal((await crew()).soldiers[0]!.points, capped.soldiers[0]!.points + 4, 'Grim teaches the most');
});

test('a reconnect settles more than one report screen of finds once and clears acknowledged manifests', async () => {
  const { pays, read, crew, database, id } = await world();
  const before = await crew();
  const first = before.soldiers[0]!;
  const receipt = (i: number) => {
    const data = { credits: 10, alloy: 0, shards: 0, ...flownFor(i * 3, i * 3 + 2) };
    const people = [sent(first, { gun: first.weapon, shots: 1 })];
    return mission('away' + i, {
      ...data,
      sortie: sortie('away' + i, people, {
        at: data.until,
        credits: data.credits,
        ...(i === 0 && { cargo: [packOf(first, [gunIn(before, 2), ...goods])] }),
      }),
    });
  };
  const queue = async () => {
    const row = await database.prepare('SELECT body FROM earnings WHERE account_id = ?1').bind(id).first<Row>();
    return JSON.parse(row!.body) as Earnings;
  };
  for (let i = 0; i < 19; i++) await pays(receipt(i));
  const settled = await crew();
  assert.equal(settled.guns.length, before.guns.length + 1);
  assert.equal(settled.guns[0]!.xp, 19 * 11);
  assert.equal(settled.soldiers[0]!.missions, first.missions + 19);
  assert.equal(settled.reports.length, 12);
  assert.deepEqual([countCargo(settled, 'material'), countCargo(settled, 'grip', 2)], [5, 1]);
  assert.deepEqual(await crew(), settled, 'only the twelve latest reports are visible');
  await pays(receipt(19));
  assert.equal((await queue()).sorties.length, 1);
  assert.equal(await pays(receipt(0)), true);
  assert.deepEqual((await read()).haul.paid, [200, 0]);
  assert.deepEqual((await crew()).goods, settled.goods);
  for (let i = 20; i < 155; i++) {
    await pays(receipt(i));
    if (i % 12 === 0) await crew();
  }
  const after = await crew();
  assert.equal(after.soldiers[0]!.missions, first.missions + 155);
  assert.equal((await queue()).receipts?.length, 128);
  assert.equal(await pays(receipt(0)), true, 'an old room retry cannot earn the weapon again');
  assert.deepEqual((await read()).haul.paid, [1550, 0]);
  assert.deepEqual(await crew(), after);
});

test('mission XP agrees with the account award when a stale manifest lists the wrong Credits', async () => {
  const { pays, crew } = await world();
  const initial = await crew();
  const lead = initial.soldiers[0]!;
  const result = sortie('real', [sent(lead, { shots: 2, gun: lead.weapon })], { credits: 900 });
  await pays(mission(result.id, { credits: 20, sortie: result }));
  const paid = await crew();
  assert.equal(paid.guns[0]!.xp, 22);
  assert.equal(paid.credits, initial.credits + 20);
  assert.equal(paid.reports[0]?.credits, 20);
});

test('an interrupted crew write keeps all pending receipts until the next read and lets the room retry', async () => {
  const { pays, crew, read } = await world();
  const first = (await crew()).soldiers[0]!;
  const data = (n: number) => {
    const id = 'pending' + n;
    const sortieData = sortie(id, [sent(first, { gun: first.weapon, shots: 1 })], { at: now + n, credits: 2 });
    return mission(id, { credits: 2, alloy: 0, shards: 0, sortie: sortieData });
  };
  for (let i = 0; i < 64; i++) assert.ok(await pays(data(i)));
  assert.ok(await pays(data(0)), 'an acknowledged retry does not need another place in the queue');
  await assert.rejects(pays(data(64)), /settlement/);
  assert.deepEqual((await read()).haul.paid, [128, 0]);
  assert.equal((await crew()).guns[0]!.xp, 192);
  assert.ok(await pays(data(64)));
  assert.deepEqual((await read()).haul.paid, [130, 0]);
  assert.equal((await crew()).guns[0]!.xp, 195);
});

test('overlapping unpaid missions train a serial only once, without costing the next win its Credit XP', async () => {
  const { pays, crew } = await world();
  const before = await crew();
  const first = before.soldiers[0]!;
  const missionWithFire = (id: string, shots: number, credits = 0, start = 0) => {
    const times = flownFor(start, start + 4);
    const team = [sent(first, { gun: first.weapon, shots, creditedShots: 1000 })];
    return mission(id, {
      ...times,
      credits,
      alloy: 0,
      shards: 0,
      sortie: sortie(id, team, { primary: credits > 0, at: times.until, credits }),
    });
  };
  await pays(missionWithFire('failed', 40));
  assert.equal((await crew()).guns[0]!.xp, 40);
  await pays(missionWithFire('failed again', 20));
  assert.equal((await crew()).guns[0]!.xp, 40);
  await pays(missionWithFire('more shots', 70));
  assert.equal((await crew()).guns[0]!.xp, 70);
  await pays(missionWithFire('won', 150, 80));
  const won = await crew();
  assert.equal(won.guns[0]!.xp, 180);
  assert.equal(won.credits, before.credits + 80);
  assert.equal(won.mastery['Jovian/0'], 80);
  await pays(missionWithFire('late', 200));
  assert.equal((await crew()).guns[0]!.xp, 180);
  await pays(missionWithFire('unrelated', 25, 0, 4));
  assert.equal((await crew()).guns[0]!.xp, 205);
});

test('incremental payouts cannot evict the first overlapping award and reopen the same loot window', async () => {
  const { pays, crew } = await world();
  const before = await crew();
  const lead = before.soldiers[0]!;
  for (let n = 0; n < 12; n++) {
    const id = 'overlap-' + n;
    const credits = 100 + n;
    const times = flownFor(0, 4);
    const team = [sent(lead, { gun: lead.weapon, shots: 12 })];
    await pays(
      mission(id, {
        ...times,
        credits,
        alloy: 0,
        shards: 0,
        sortie: sortie(id, team, { at: times.until, credits, weapon: 1 }),
      }),
    );
  }
  const settled = await crew();
  assert.equal(settled.credits, before.credits + 111);
  assert.equal(settled.guns.length, before.guns.length + 1);
  assert.equal(settled.guns[0]!.xp, 112);
  assert.equal(settled.soldiers[0]!.missions, lead.missions + 12);
});

test('replacing a slot while a flight is paying transfers no earnings to the new commander', async () => {
  for (const existing of [false, true]) {
    const { pays, crew, database, id, save, read } = await world();
    if (existing) await pays(mission('previous', { seed: 9 }));
    const lead = (await crew()).soldiers[0]!;
    const pending = pays(
      mission('last', {
        seed: 9,
        sortie: sortie('last', [sent(lead, { gun: lead.weapon, shots: 50 })], {
          cargo: [packOf(lead, goods)],
        }),
      }),
    );
    const deleted = deleteSave(database, id, game);
    const fresh = save({ ...file, intro: { seed: 10 } });
    await Promise.all([deleted, fresh]);
    assert.equal(await pending, false);
    const next = await crew();
    assert.deepEqual((await read()).haul, file.haul);
    assert.equal(next.reports.length, 0);
    assert.equal(next.guns.length, 1);
    assert.equal(next.guns[0]!.xp, 0);
    assert.equal(countCargo(next, 'material'), 0);
    assert.equal(next.shards ?? 0, 0);
  }
});

test('a delayed receipt cannot pay the same manifest again after its full inventory rolls off the queue', async () => {
  const { pays, crew, read } = await world();
  const lead = (await crew()).soldiers[0]!;
  const cargo = [packOf(lead, goods)];
  const first = mission('m0', { sortie: sortie('m0', [sent(lead)], { cargo }) });
  assert.ok(await pays(first));
  assert.equal(countCargo(await crew(), 'material'), 5);
  for (let i = 1; i <= 4; i++) {
    assert.ok(await pays(mission('m' + i)));
    await crew();
  }
  const before = await crew();
  const file = await read();
  assert.ok(await pays(first));
  assert.deepEqual(await read(), file);
  assert.deepEqual(await crew(), before);
});

test('overlapping field reports pay for the carried serial once without copying newly recovered gear', async () => {
  const { pays, crew, database, id } = await world();
  const lead = (await crew()).soldiers[0]!;
  const cargo = [
    {
      id: lead.id,
      equipped: lead.weapon,
      deployed: ['i9', 'ia'],
      items: [
        { id: 'i9', kind: 'medkit' as const, tier: 0, count: 1, x: 0, y: 0 },
        { id: 'ia', kind: 'material' as const, tier: 0, count: 6, found: 2, x: 2, y: 0 },
        { id: 'field-extra', kind: 'material' as const, tier: 0, count: 3, x: 3, y: 0 },
      ],
    },
  ];
  const receipt = (name: string) =>
    mission(name, { ...flownFor(2, 12), sortie: sortie(name, [sent(lead, { gun: lead.weapon })], { cargo }) });
  assert.ok(await pays(receipt('first')));
  assert.ok(await pays(receipt('overlapping')));
  const row = await database.prepare('SELECT body FROM earnings WHERE account_id = ?1').bind(id).first<Row>();
  const { sorties } = JSON.parse(row!.body) as Earnings;
  assert.deepEqual(
    sorties.at(-1)!.cargo?.[0]?.items.map(({ id }) => id),
    ['i9', 'ia'],
  );
  assert.equal(sorties.at(-1)!.cargo![0]!.items[1]!.count, 4);
  assert.equal(sorties.at(-1)!.cargo![0]!.items[1]!.found, undefined);
  assert.equal(countCargo(await crew(), 'material'), 5);
});

test('a full crew wallet cannot strand a pending payment or consume its retry', async () => {
  const { pays, crew, database, id, read, rows } = await world();
  const initial = await crew();
  const balance = Number.MAX_SAFE_INTEGER;
  // Sales credit the crew directly, so the campaign bank can be far below the spendable balance.
  const setCredits = async (credits: number) =>
    database
      .prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1')
      .bind(id, JSON.stringify({ ...initial, credits }))
      .run();
  const first = mission('first');
  const next = mission('next');
  await setCredits(balance - 199);
  assert.ok(await pays(first));
  await assert.rejects(pays(next), /full/);
  assert.equal(await rows('earnings'), 1);
  assert.deepEqual((await read()).haul.paid, [100, 10]);
  assert.equal((await crew()).credits, balance - 99);
  await setCredits(balance - 200);
  assert.ok(await pays(next));
  assert.ok(await pays(next));
  assert.deepEqual((await read()).haul.paid, [200, 20]);
  assert.equal((await crew()).credits, balance);
});

test('an unclaimed legacy refund is reserved before the first room payment', async () => {
  const { save, pays, crew, rows } = await world();
  const balance = Number.MAX_SAFE_INTEGER;
  const keep = (credits: number) => save({ ...file, haul: { bank: { ...file.haul.bank, credits } } });
  await keep(balance - 114);
  await assert.rejects(pays(mission('new-crew')), /full/);
  assert.equal(await rows('earnings'), 0);
  await keep(balance - 115);
  assert.ok(await pays(mission('new-crew')));
  assert.equal((await crew()).credits, balance);
});

test('a concurrent sale makes a pending award recheck the crew balance', async () => {
  const { database, id, pays, crew, rows } = await world();
  const initial = await crew();
  const credit = database
    .prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1')
    .bind(id, JSON.stringify({ ...initial, credits: Number.MAX_SAFE_INTEGER }));
  const pending = pays(mission('race'));
  await credit.run();
  await assert.rejects(pending, /full/);
  assert.equal(await rows('earnings'), 0);
  assert.equal((await crew()).credits, Number.MAX_SAFE_INTEGER);
});

test('a pending checkpoint pickup reserves bank space without paying it twice', async () => {
  for (const kind of ['credits', 'alloy'] as const) {
    const { save, read, rows, pays } = await world();
    const receipt = mission('checkpoint');
    const most = Number.MAX_SAFE_INTEGER - receipt[kind];
    const checkpoint = (value: number) =>
      save({
        ...file,
        save: 'search',
        haul: {
          bank: { credits: 0, alloy: 0, [kind]: value },
          field: { [kind]: 2 },
          claims: [1],
        },
      });
    await checkpoint(most - 1);
    await assert.rejects(pays(receipt), /full/);
    assert.equal(await rows('earnings'), 0);
    await checkpoint(most - 2);
    assert.ok(await pays(receipt));
    const { haul } = await read();
    assert.equal((haul.bank as Record<string, number>)[kind], Number.MAX_SAFE_INTEGER - 2);
    assert.deepEqual(haul.field, { [kind]: 2 });
  }
});

test('a mission counts once toward the titles’ tasks, and the last of them gives the title', async () => {
  const { pays, read, database, id } = await world();
  const titles = async () => (await crewOf(database, id, 0, now)).titles;
  const deeds = (more: Partial<Deeds> = {}): Deeds => ({
    ...{ kind: 'hold', level: 3, region: 'tern/cold-harbor', won: true, home: true, jobs: [] },
    ...{ kills: 40, rescues: 2, stands: 0, ...more },
  });
  const times = (nth: number) => ({ began: now + nth * 20 * minute, until: now + nth * 20 * minute + 15 * minute });
  assert.deepEqual(await titles(), { earned: [], tasks: {} });
  assert.equal(await pays(mission('m0', { ...times(0), deeds: deeds() })), true);
  assert.equal(await pays(mission('m0', { ...times(0), deeds: deeds() })), true, 'the room asks again');
  assert.equal((await titles()).tasks['defenses'], 1);
  // A second page that plays them at the same time, and a room from before the tasks.
  assert.equal(await pays(mission('m0b', { ...times(0), credits: 900, deeds: deeds({ kills: 900 }) })), true);
  assert.equal(await pays(mission('m1', times(1))), true);
  assert.deepEqual([(await titles()).tasks['defenses'], (await titles()).tasks['defense-kills']], [1, 40]);
  // One that paid nothing was flown all the same.
  const unpaid = { credits: 0, alloy: 0, shards: 0, ...times(5) };
  assert.equal(await pays(mission('m5', { ...unpaid, deeds: deeds({ won: false, kills: 5 }) })), true);
  assert.equal(await pays(mission('m5b', { ...times(5), deeds: deeds({ kills: 900 }) })), true);
  assert.deepEqual([(await titles()).tasks['defenses'], (await titles()).tasks['defense-kills']], [1, 45]);
  assert.equal('titles' in (await read()), false, 'a file names none until one is theirs');
  const short: TitleRecord = {
    earned: [],
    tasks: { rescues: 250, 'rescues-hard': 50, stands: 24, everyone: 100, 'defense-regions': ['tern/cold-harbor'] },
  };
  const row = await database
    .prepare('SELECT body FROM earnings WHERE account_id = ?1')
    .bind(id)
    .first<{ body: string }>();
  await database
    .prepare('UPDATE earnings SET body = ?2 WHERE account_id = ?1')
    .bind(id, JSON.stringify({ ...(JSON.parse(row!.body) as Earnings), titles: short }))
    .run();
  assert.equal(await pays(mission('m2', { ...times(2), deeds: deeds({ stands: 1 }) })), true);
  const now_ = await titles();
  assert.deepEqual([now_.earned, now_.tasks['defense-regions']], [[21], ['tern/cold-harbor']]);
  assert.deepEqual(((await read()) as { titles?: number[] }).titles, [21]);
});

test('the titles a commander’s level gave them stay theirs, and no level gives another once a mission counts', async () => {
  const { pays, read, save, replace, database, id } = await world();
  const earned = async () => (await crewOf(database, id, 0, now)).titles.earned;
  const banked = (credits: number) => ({ ...file, haul: { bank: { ...file.haul.bank, credits } } });
  await replace(banked(41_200));
  const held = await earned();
  assert.deepEqual(held, [9, 12]);
  assert.deepEqual(((await read()) as { titles?: number[] }).titles, held);
  await pays(mission('m1', { credits: 400_000 }));
  assert.deepEqual(await earned(), held, 'the mission that would have reached the rest gives none of them');
  // A row from before the tasks, with pay that the file has not had yet.
  await replace(banked(0));
  await database
    .prepare('INSERT OR REPLACE INTO earnings (account_id, game, body) VALUES (?1, ?2, ?3)')
    .bind(id, game, JSON.stringify({ credits: 41_200, alloy: 0, shards: 0, sorties: [] }))
    .run();
  assert.deepEqual(await earned(), held);
  await replace(banked(41_200));
  await pays(mission('m2'));
  // No file has a say in it, whoever wrote it.
  await save({ ...banked(441_200), titles: [24] });
  assert.deepEqual(((await read()) as { titles?: number[] }).titles, held);
  await replace({ ...banked(0), titles: [24] });
  assert.deepEqual([await earned(), 'titles' in (await read())], [[], false], 'another commander in the slot has none');
});

test('the accounts enforce the slot, then credit each serial once across overlapping flights and slot swaps', async () => {
  const { crew, database, id, pays } = await world();
  const before = await crew();
  const lead = before.soldiers[0]!;
  const gun = lead.weapon;
  const secondary = storeGun(before, 8, 'Recovered');
  const seed = () =>
    database.prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1').bind(id, JSON.stringify(before)).run();
  const equip = () =>
    crewOf(database, id, 0, now, {
      desk: 'gear',
      order: { revision: boardOf(before).revision, id: lead.id, gun: secondary, slot: 'secondary' },
    });
  await seed();
  assert.match((await equip()).refused!, /Cross-Trained/);
  lead.handling = 'H7';
  await seed();
  assert.equal((await equip()).refused, null);
  assert.equal((await crew()).soldiers[0]!.secondary, secondary);
  const receipt = (name: string, shots: number, secondaryShots: number, credits: number, swapped = false) => {
    const [primary, spare] = swapped ? ([secondary, gun] as const) : ([gun, secondary] as const);
    const times = flownFor(0, 4);
    const team = [sent(lead, { gun: primary, secondary: spare, shots, secondaryShots, creditedSecondaryShots: 1000 })];
    const cargo = [{ id: lead.id, equipped: primary, secondary: spare, items: [], deployed: [] }];
    return mission(name, {
      ...times,
      credits,
      alloy: 0,
      shards: 0,
      sortie: sortie(name, team, { credits, cargo, at: times.until }),
    });
  };
  const points = async () => (await crew()).guns.map((copy) => copy.xp);
  assert.ok(await pays(receipt('first', 0, 35, 0)));
  assert.deepEqual(await points(), [0, 35]);
  assert.ok(await pays(receipt('concurrent', 20, 45, 0, true)));
  assert.deepEqual(await points(), [45, 35]);
  const paid = receipt('paid', 50, 62, 100);
  assert.ok(await pays(paid));
  assert.ok(await pays(paid));
  assert.deepEqual(await points(), [150, 162]);
  assert.ok(await pays(receipt('overlap', 80, 90, 100)));
  assert.deepEqual(await points(), [150, 162]);
  const after = await crew();
  assert.equal(after.credits, before.credits + 100);
  assert.equal(after.soldiers[0]!.secondary, secondary);
  assert.deepEqual(after.mastery, { 'Jovian/0': 100, 'Jovian/8': 100 });
});

test('a late receipt is read only for its own account and slot, and cannot credit a replacement', async () => {
  const { pays, read, replace, ask, token, guest } = await world();
  const check = async (session = token, slot = 0, receipt = 'm1') =>
    (await ask('POST', '/v1/crew', { token: session, body: { slot, receipt } })).body;
  assert.deepEqual(await check(), { paid: false });
  assert.equal(await pays(mission('m1')), true);
  const before = await read();
  assert.deepEqual(await check(), { paid: true });
  assert.deepEqual(await check(token, 1), { paid: false });
  assert.deepEqual(await check(token, 0, 'm2'), { paid: false });
  assert.deepEqual(await check(await guest()), { paid: false });
  assert.equal((await ask('POST', '/v1/crew', { token, body: { slot: 0, receipt: 'm1', order: {} } })).status, 400);
  assert.deepEqual(await read(), before);
  await replace({ ...file, intro: { seed: 11 } });
  assert.deepEqual(await check(), { paid: false });
});
