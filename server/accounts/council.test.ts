import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../../shared/armory.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { War } from '../../shared/war/war.ts';
import { accounts } from './accountsForTests.ts';
import type { Fought, Voter } from './ballots.ts';
import type { Db } from './database.ts';
import { sweep } from './housekeeping.ts';
import { HOUR } from './limits.ts';
import { deleteSave, keepSave } from './saves.ts';
import { newSession } from './sessions.ts';
import { count, theWar } from './war.ts';

const tally = (war: War, faction: Foundry = 'Jovian', choice = 0) => war.councils![faction].choices[choice]!.votes;

async function council() {
  const { ask, clock, deps, rows, guest } = accounts(),
    { database } = deps;
  const look = () => theWar(database, clock.now);
  const initial = await look(),
    front = initial.fronts.find(({ attacker }) => attacker === 'Lattice')!;
  /** A new commander in the slot, once whoever had it is deleted. */
  const save = async (account: string, slot: number, pledge: Foundry | null, seed = 7) => {
    await deleteSave(database, account, savedGame(slot));
    const file = JSON.stringify({ alias: 'Quill', pledge, intro: { seed } });
    return keepSave(database, account, savedGame(slot), file, clock.now, true);
  };
  const player = async (account: string, faction: Foundry = 'Jovian', discord = false) => {
    await database
      .prepare('INSERT INTO accounts (id, username, discord_id, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(account, discord ? null : account, discord ? account : null, clock.now)
      .run();
    await save(account, 0, faction);
    const token = await newSession(database, account, clock.now);
    const seat = (slot = 0, pledged = faction): Voter => ({
      account,
      slot,
      faction: pledged,
      alias: 'Quill',
      seed: 7,
      began: clock.now,
    });
    return { token, seat };
  };
  const choice = (faction: Foundry = 'Jovian', index = 0, slot = 0, war = initial) => {
    const round = war.councils![faction];
    return { slot, opened: round.opened, region: round.choices[index]!.region };
  };
  const post = (token: string, body: unknown = choice()) => ask('POST', '/v1/council', { token, body });
  const read = (token: string) => ask('GET', '/v1/war', { token });
  let number = 0;
  const mission = (voters: Voter[], patch: Partial<Fought> = {}): Fought => ({
    id: 'flight-' + ++number,
    region: front.region,
    opened: front.opened,
    level: 0,
    out: true,
    pledges: voters.map(({ faction }) => faction),
    voters,
    ...patch,
  });
  const report = (flight: Fought) => count(database, flight, clock.now);
  return { clock, database, look, initial, save, player, choice, post, read, mission, report, rows, guest, deps };
}

test('only a permanent account with its own saved pledge can endorse a current proposal', async () => {
  const { player, post, guest, choice, save, look, rows } = await council();
  const { token } = await player('ada');
  assert.equal((await post(await guest())).status, 403);
  await save('ada', 1, null);
  for (const slot of [1, 2]) assert.equal((await post(token, { ...choice(), slot })).status, 403);
  for (const body of [
    null,
    {},
    { ...choice(), slot: 4 },
    { ...choice(), slot: '0' },
    { ...choice(), opened: 1.5 },
    { ...choice(), region: 1 },
    { ...choice(), faction: 'Crimson' },
    { ...choice(), counted: true },
  ])
    assert.equal((await post(token, body)).status, 400);
  for (const body of [
    { ...choice(), opened: -24 },
    { ...choice(), region: 'not-an-option' },
  ])
    assert.equal((await post(token, body)).status, 409);
  assert.equal(await rows('council_ballots'), 0);
  assert.equal((await post((await player('bea', 'Jovian', true)).token)).status, 200, 'Discord alone is sufficient');
  assert.equal(tally(await look()), 0);
});

test('one account choice across slots, private until counted and earned only after the last change', async () => {
  const { player, read, post, choice, look, clock, save, report, mission, database, rows } = await council();
  const { token, seat } = await player('secret-owner'),
    other = await player('other');
  const posted = await post(token);
  const { opened, region } = choice();
  assert.equal(posted.body['now'], clock.now);
  assert.equal(posted.response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(posted.body['ballot'], { opened, region, faction: 'Jovian', counted: false });
  assert.deepEqual((await read(token)).body, posted.body);
  assert.equal(Object.hasOwn((await read(other.token)).body, 'ballot'), false);
  assert.equal(Object.hasOwn(await look(), 'ballot'), false);
  assert.equal(Object.hasOwn(posted.body, 'counted'), false);
  const before = seat();
  clock.now++;
  await save('secret-owner', 1, 'Dorset');
  const changed = choice('Dorset', 0, 1);
  assert.equal((await post(token, changed)).status, 200);
  await report(mission([{ ...before, slot: 1, faction: 'Dorset' }]));
  assert.equal(tally(await look(), 'Dorset'), 0, 'a mission already under way cannot count');
  clock.now++;
  await report(mission([seat()]));
  assert.equal(tally(await look(), 'Dorset'), 0, 'another faction cannot cast the vote');
  await save('secret-owner', 2, 'Dorset');
  const launched = mission([seat(2, 'Dorset')]);
  clock.now++;
  await post(token, changed);
  await report(launched);
  await report(launched);
  await report(mission([seat(1, 'Dorset')]));
  const owner = await read(token);
  assert.deepEqual(owner.body['ballot'], { opened, region: changed.region, faction: 'Dorset', counted: true });
  assert.equal(owner.response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(tally(await look(), 'Dorset'), 1);
  assert.equal(tally(await look()), 0);
  assert.equal(await rows('council_ballots'), 1);
  const shared = JSON.stringify(await look());
  for (const privateWord of ['secret-owner', 'Quill', 'chosen_at', 'seal'])
    assert.equal(shared.includes(privateWord), false);
  await deleteSave(database, 'secret-owner', savedGame(1));
  await deleteSave(database, 'secret-owner', savedGame(2));
  assert.equal((await post(token)).status, 409, 'erasing commanders cannot buy a second vote');
  await database.prepare("DELETE FROM accounts WHERE id = 'secret-owner'").run();
  assert.equal(await rows('council_ballots'), 0, 'private choices go with the account');
  assert.equal(tally(await look(), 'Dorset'), 1, 'public totals are final');
});

test('a loss, stale front, forged pledge or replaced commander cannot seal an endorsement', async () => {
  const { player, post, look, clock, save, mission, report } = await council();
  const { token, seat } = await player('ada');
  await post(token);
  clock.now++;
  for (const change of [{ out: false }, { opened: -1 }, { pledges: ['Crimson'] as const }])
    await report(mission([seat()], change));
  await save('ada', 0, 'Jovian', 8);
  await report(mission([seat()]));
  await save('ada', 0, 'Crimson');
  await report(mission([seat()]));
  assert.equal(tally(await look()), 0);
});

test('each human in a mixed Company backs their own faction once, even on concurrent retries', async () => {
  const { player, post, choice, look, clock, mission, report } = await council();
  const ada = await player('ada'),
    ben = await player('ben', 'Dorset'),
    cyd = await player('cyd');
  await post(ada.token);
  await post(ben.token, choice('Dorset'));
  await post(cyd.token, choice('Jovian', 1));
  clock.now++;
  const squad = mission([ada.seat(), ben.seat(), cyd.seat(), ada.seat()]);
  await Promise.all([report(squad), report(squad), report(mission([ada.seat(), cyd.seat()]))]);
  const war = await look();
  assert.deepEqual([tally(war), tally(war, 'Dorset'), tally(war, 'Jovian', 1), war.counted.length], [1, 1, 1, 2]);
});

test('a vote lock and its public tally roll back together, then recheck every seat on contention', async () => {
  const { player, post, choice, look, clock, database, read, mission, report } = await council();
  const ada = await player('ada'),
    ben = await player('ben');
  await post(ada.token);
  await post(ben.token);
  clock.now++;
  const flight = mission([ada.seat(), ben.seat()]);
  await database.prepare("CREATE TRIGGER fail BEFORE UPDATE ON war BEGIN SELECT RAISE(ABORT, 'offline'); END").run();
  await assert.rejects(report(flight), /offline/);
  await database.prepare('DROP TRIGGER fail').run();
  assert.equal(tally(await look()), 0);
  assert.deepEqual((await read(ada.token)).body['ballot'], {
    opened: 0,
    region: choice().region,
    faction: 'Jovian',
    counted: false,
  });
  let changed = false;
  const racing: Db = {
    prepare: (sql) => database.prepare(sql),
    batch: async (statements) => {
      if (!changed) {
        changed = true;
        clock.now++;
        assert.equal((await post(ben.token, choice('Jovian', 1))).status, 200);
      }
      return database.batch(statements);
    },
  };
  await count(racing, flight, clock.now);
  assert.equal(changed, true);
  assert.equal(tally(await look()), 1);
  assert.equal(tally(await look(), 'Jovian', 1), 0);
  assert.equal((await post(ada.token, choice('Jovian', 1))).status, 409);
});

test('the next round drops old choices and a delayed room cannot earn the next vote', async () => {
  const { player, post, read, clock, look, choice, initial, mission, report, rows } = await council();
  const { token, seat } = await player('ada');
  await post(token);
  clock.now++;
  const before = seat();
  await report(mission([before]));
  clock.now = initial.councils!.Jovian.ends * HOUR;
  const next = await look();
  assert.equal(Object.hasOwn((await read(token)).body, 'ballot'), false);
  assert.equal((await post(token)).status, 409);
  const fresh = choice('Jovian', 0, 0, next);
  assert.equal((await post(token, fresh)).status, 200);
  assert.equal(await rows('council_ballots'), 1);
  const front = next.fronts.find(({ attacker }) => attacker === 'Lattice' || attacker === null)!;
  const patch = { region: front.region, opened: front.opened };
  await report(mission([before], patch));
  assert.equal(tally(await look()), 0);
  clock.now++;
  await report(mission([seat()], patch));
  assert.equal(tally(await look()), 1);
});

test('a burst of missions across fronts preserves every independent vote and report', async () => {
  const { player, post, clock, look, initial, mission, report } = await council();
  const players = await Promise.all(Array.from({ length: 32 }, (_none, index) => player('seat-' + index)));
  await Promise.all(players.map(async ({ token }) => assert.equal((await post(token)).status, 200)));
  clock.now++;
  const fronts = initial.fronts.filter(({ attacker }) => attacker === 'Lattice' || attacker === null);
  await Promise.all(
    Array.from({ length: 16 }, (_none, index) => {
      const { region, opened } = fronts[index % fronts.length]!;
      const people = players.slice(2 * index, 2 * index + 2).map(({ seat }) => seat());
      return report(mission(people, { region, opened }));
    }),
  );
  const war = await look();
  assert.deepEqual([tally(war), war.counted.length], [players.length, 16]);
});

test('the sweep forgets expired choices without changing the result', async () => {
  const { player, post, database, clock, initial, report, mission, rows, look } = await council();
  const { token, seat } = await player('ada');
  await post(token);
  clock.now++;
  await report(mission([seat()]));
  clock.now = initial.councils!.Jovian.ends * HOUR;
  await sweep(database, clock.now - 1);
  assert.equal(await rows('council_ballots'), 1);
  await sweep(database, clock.now);
  assert.equal(await rows('council_ballots'), 0);
  assert.equal((await look()).councils!.Jovian.previous!.total, 1);
});

test('the endorsement limit follows the account across devices without slowing other voters', async () => {
  const { player, post, database, clock } = await council();
  const { token } = await player('ada');
  for (let retry = 0; retry < 30; retry++) assert.equal((await post(token)).status, 200);
  const second = await newSession(database, 'ada', clock.now);
  assert.equal((await post(second)).status, 429);
  assert.equal((await post((await player('ben')).token)).status, 200);
});

test('a receipt failure rolls the vote, freight and influence back together, then a retry may commit', async () => {
  const { player, post, read, clock, look, report, mission, rows, database } = await council();
  const ada = await player('ada');
  await post(ada.token);
  clock.now++;
  const flight = mission([ada.seat()]);
  const before = await look();
  await database
    .prepare("CREATE TRIGGER fail BEFORE INSERT ON war_receipts BEGIN SELECT RAISE(ABORT, 'receipt failed'); END")
    .run();
  await assert.rejects(report(flight), /receipt failed/);
  await database.prepare('DROP TRIGGER fail').run();
  assert.deepEqual(await look(), before);
  assert.equal(await rows('war_receipts'), 0);
  assert.equal(((await read(ada.token)).body['ballot'] as { counted: boolean }).counted, false);
  const receipts = await Promise.all(Array.from({ length: 16 }, () => report(flight)));
  assert.ok(receipts[0]!.delivery);
  assert.ok(receipts.every((entry) => entry.bar === receipts[0]!.bar));
  assert.equal(tally(await look()), 1);
  assert.equal(await rows('war_receipts'), 1);
  const saved = await database.prepare('SELECT body FROM war_receipts').first<{ body: string }>();
  assert.doesNotMatch(saved!.body, /ada|Quill|began|voters/);
});

test('a roster cannot turn a single pledged seat or a future launch into extra account votes', async () => {
  const { player, post, clock, look, report, mission } = await council();
  const ada = await player('ada'),
    ben = await player('ben');
  await post(ada.token);
  await post(ben.token);
  clock.now++;
  const tooMany = mission([ada.seat(), ben.seat()], { pledges: ['Jovian'] });
  assert.ok((await report(tooMany)).moved);
  await report(mission([{ ...ada.seat(), began: clock.now + 1 }]));
  assert.equal(tally(await look()), 0);
  await report(mission([ada.seat(), ben.seat()]));
  assert.equal(tally(await look()), 2);
});

test('a delayed endorsement cannot replace a more recent choice made on another device', async () => {
  const { player, read, post, choice, clock, deps, mission, report, look } = await council();
  const ada = await player('ada');
  const accept = deps.tokens.limit.bind(deps.tokens);
  let resume!: () => void;
  deps.tokens.limit = () =>
    new Promise((done) => {
      resume = () => done({ success: true });
    });
  const delayed = post(ada.token);
  deps.tokens.limit = accept;
  clock.now++;
  const fresh = choice('Jovian', 1);
  assert.equal((await post(ada.token, fresh)).status, 200);
  clock.now++;
  const flight = mission([ada.seat()]);
  resume();
  assert.equal((await delayed).status, 409);
  await report(flight);
  assert.equal(tally(await look(), 'Jovian', 1), 1);
  assert.deepEqual((await read(ada.token)).body['ballot'], {
    opened: fresh.opened,
    region: fresh.region,
    faction: 'Jovian',
    counted: true,
  });
});

test('a private read delayed at midnight shows the new round and its matching clock', async () => {
  const { player, post, read, deps, clock, initial } = await council();
  const { token } = await player('ada');
  await post(token);
  const end = initial.councils!.Jovian.ends;
  clock.now = end * HOUR - 1;
  let resume!: () => void;
  deps.tokens.limit = () =>
    new Promise((done) => {
      resume = () => done({ success: true });
    });
  const delayed = read(token);
  clock.now++;
  resume();
  const { body } = await delayed;
  assert.equal(body['hour'], end);
  assert.equal(body['now'], clock.now);
  assert.ok(!body['ballot']);
});

test('two slow endorsements are ordered by arrival, with eligibility starting only once chosen', async () => {
  const { player, post, choice, clock, deps, mission, report, look } = await council();
  const ada = await player('ada');
  const queue: (() => void)[] = [];
  deps.tokens.limit = () =>
    new Promise((done) => {
      queue.push(() => done({ success: true }));
    });
  const earlier = post(ada.token);
  clock.now++;
  const later = post(ada.token, choice('Jovian', 1));
  clock.now++;
  const before = mission([ada.seat()]);
  queue.shift()!();
  assert.equal((await earlier).status, 200);
  clock.now++;
  queue.shift()!();
  assert.equal((await later).status, 200);
  await report(before);
  assert.equal(tally(await look(), 'Jovian', 1), 0);
  clock.now++;
  await report(mission([ada.seat()]));
  assert.equal(tally(await look(), 'Jovian', 1), 1);
});

test('reaffirming the current choice supersedes an older pending edit and preserves a flight in progress', async () => {
  const { player, post, choice, clock, deps, mission, report, look } = await council();
  const ada = await player('ada');
  await post(ada.token);
  clock.now++;
  const flight = mission([ada.seat()]);
  const accept = deps.tokens.limit.bind(deps.tokens);
  let resume!: () => void;
  deps.tokens.limit = () =>
    new Promise((done) => {
      resume = () => done({ success: true });
    });
  const delayed = post(ada.token, choice('Jovian', 1));
  deps.tokens.limit = accept;
  clock.now++;
  assert.equal((await post(ada.token)).status, 200);
  resume();
  assert.equal((await delayed).status, 409);
  await report(flight);
  assert.equal(tally(await look()), 1);
});

test('contradictory seats and malformed identity evidence carry ground but no votes', async () => {
  const { player, post, clock, look, report, mission } = await council();
  const ada = await player('ada'),
    ben = await player('ben');
  await post(ada.token);
  await post(ben.token);
  clock.now += 2;
  const seats = [
    [ada.seat(), { ...ben.seat(), began: clock.now - 1 }],
    [ada.seat(), { ...ada.seat(), slot: 1 }],
    [ada.seat(), { ...ben.seat(), alias: true }],
    [ada.seat(), { ...ben.seat(), seed: true }],
    [ada.seat(), null],
    { account: 'ada' },
  ];
  for (const voters of seats) {
    const result = await report(mission([ada.seat(), ben.seat()], { voters: voters as Voter[] }));
    assert.ok(result.moved);
    assert.equal(tally(await look()), 0);
  }
  await report(mission([ada.seat(), ben.seat()]));
  assert.equal(tally(await look()), 2);
});

test('a flight still checking seats at midnight cannot add a vote to the closed round', async () => {
  const { player, post, database, clock, initial, mission, look, rows } = await council();
  const ada = await player('ada');
  await post(ada.token);
  const closes = initial.councils!.Jovian.ends * HOUR;
  clock.now = closes - 1;
  const flight = mission([ada.seat()]);
  let first = true;
  const result = await count(database, flight, () => {
    if (first) {
      first = false;
      return clock.now;
    }
    return closes;
  });
  clock.now = closes;
  const after = await look();
  assert.equal(after.councils!.Jovian.previous!.total, 0);
  assert.equal(tally(after), 0);
  assert.equal(await rows('war_receipts'), 1);
  assert.ok(result.moved);
});

test('a private choice leaves the public version alone until the mission commits', async () => {
  const { player, post, read, clock, mission, report, database } = await council();
  const ada = await player('ada');
  const before = await read(ada.token);
  assert.equal(before.body['version'], 1);
  assert.equal((await post(ada.token)).body['version'], 1);
  clock.now++;
  const flight = mission([ada.seat()]);
  await report(flight);
  await report(flight);
  const after = await read(ada.token);
  assert.equal(after.body['version'], 2);
  assert.equal((await post(ada.token)).body['version'], 2);
  assert.equal((await database.prepare('SELECT version FROM war').first<{ version: number }>())!.version, 2);
});

test('a clock just behind the shared war cannot return yesterday with today’s ballot', async () => {
  const { player, read, post, clock, choice, look, initial } = await council();
  const { token } = await player('ada');
  clock.now = initial.councils!.Jovian.ends * HOUR;
  const next = await look();
  assert.equal((await post(token, choice('Jovian', 0, 0, next))).status, 200);
  clock.now--;
  const { body } = await read(token);
  assert.equal(body['hour'], next.hour);
  assert.equal(body['now'], next.hour * HOUR);
});

test('a boolean in a replaced save cannot impersonate seed one and an old commander without a seed still qualifies', async () => {
  const { player, post, clock, look, report, mission, database } = await council();
  const ada = await player('ada');
  await post(ada.token);
  clock.now++;
  const save = async (intro?: unknown) => {
    await deleteSave(database, 'ada', savedGame(0));
    const file = JSON.stringify({ alias: 'Quill', pledge: 'Jovian', intro });
    assert.ok(await keepSave(database, 'ada', savedGame(0), file, clock.now, true));
  };
  await save({ seed: true });
  await report(mission([{ ...ada.seat(), seed: 1 }]));
  assert.equal(tally(await look()), 0);
  await save();
  await report(mission([{ ...ada.seat(), seed: null }]));
  assert.equal(tally(await look()), 1);
});
