import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { accounts } from './accountsForTests.ts';
import { stay } from './places.ts';
import { begin, isContest } from '../../shared/war/war.ts';
import { foundryOf, groupOf, nameOf } from './commandNames.ts';
import { advance, introduce, population, posting, startWatch } from './commandPopulation.ts';
import {
  linkUnions,
  musterUnions,
  politics,
  rallyInterest,
  rememberUnions,
  sameUnion,
  unionBulletin,
  unionName,
  unionWeight,
} from './commandSociety.ts';
import { watch } from './commandWatch.ts';
import { snapshot } from './unionStore.ts';

const first = 500000;
const fronts = begin(first).fronts;
const open = { ...fronts.find((front) => !isContest(front))!, opened: first, ends: null };

function roster() {
  const rows = startWatch();
  musterUnions(rows, first, [open], new Set());
  rememberUnions(rows, first, groupOf);
  return rows;
}

test('each Union elects one leader and can replace a retired officer after a cold restart', () => {
  const rows = roster();
  const before = politics(rows);
  assert.equal(before.length, new Set(rows.map((_row, id) => groupOf(id))).size);
  for (const book of before) {
    assert.equal(groupOf(book.leader), book.key);
    assert.equal(book.campaigns, 1);
    assert.equal(book.rival, '');
  }
  const fresh = JSON.parse(JSON.stringify(rows)) as typeof rows;
  linkUnions(fresh, groupOf);
  musterUnions(fresh, first, [open], new Set());
  rememberUnions(fresh, first, groupOf);
  assert.deepEqual(politics(fresh), before);
  const prior = before[0]!;
  fresh[prior.leader]!.retired = first + 1;
  musterUnions(fresh, first + 1, [open], new Set());
  rememberUnions(fresh, first + 1, groupOf);
  const current = politics(fresh).find((book) => book.key === prior.key)!;
  assert.notEqual(current.leader, prior.leader);
  assert.equal(current.successions, 1);
  assert.equal(current.members, prior.members - 1);
  assert.deepEqual(unionBulletin(fresh[current.leader]!, first + 1, 'who leads your union?'), {
    text: nameOf(current.leader) + ' leads ' + prior.key + '.',
    citation: 'p' + current.leader,
  });
  assert.deepEqual(politics(rows), before);
});

test('a dispute can change a veteran’s posting after duty, with faction, cooldown and balances respected', () => {
  const rows = roster();
  const home = politics(rows)[0]!;
  const id = rows.findIndex((_row, index) => groupOf(index) === home.key && index !== home.leader);
  const pilot = rows[id]!;
  const { bank, xp } = pilot;
  pilot.temper!.loyalty = 1;
  pilot.membership = [id, 0, 6];
  pilot.session = [first, first, 0, 0];
  const attached = new Set(['p' + id]);
  musterUnions(rows, first + 1, [open], attached);
  assert.equal(unionName(id, pilot), home.key);
  pilot.temper!.stories.push({ at: first + 1, kind: 'argued', id: home.leader });
  rememberUnions(rows, first + 1, groupOf);
  assert.equal(pilot.membership[2], 10);
  assert.equal(politics(rows)[0]!.disputes, 1);
  pilot.session[1] = first + 1;
  musterUnions(rows, first + 2, [open], new Set());
  rememberUnions(rows, first + 2, groupOf);
  const current = unionName(id, pilot);
  assert.notEqual(current, home.key);
  const books = politics(rows);
  const joined = books.find((book) => book.key === current)!;
  assert.equal(foundryOf(joined.leader), foundryOf(id));
  assert.equal(joined.recruits, 1);
  assert.equal(books.find((book) => book.key === home.key)!.departures, 1);
  assert.ok(sameUnion(pilot, rows[joined.leader]!));
  assert.ok(!sameUnion(pilot, rows[home.leader]!));
  pilot.membership[2] = 10;
  pilot.session[1] = first + 2;
  musterUnions(rows, first + 3, [open], new Set());
  assert.equal(unionName(id, pilot), current);
  assert.equal(pilot.xp, xp);
  assert.equal(pilot.bank, bank);
  pilot.membership = [4, 0, 0];
  assert.equal(unionName(id, pilot), home.key);
});

test('a new intake can accept open campaigns once and keep its chosen postings after a reload', () => {
  const rows = startWatch();
  introduce(rows, first - 24, first);
  musterUnions(rows, first, [open], new Set());
  rememberUnions(rows, first, groupOf);
  const recent = rows.filter((row) => row.joined === first);
  assert.ok(recent.length > 0);
  for (const row of recent) row.session = [first, first, 0, 0];
  musterUnions(rows, first + 1, [open], new Set());
  rememberUnions(rows, first + 1, groupOf);
  const accepted = recent.filter((row) => row.membership?.[1] === first + 1);
  assert.ok(accepted.length > 0);
  const boards = politics(rows);
  assert.equal(
    boards.reduce((sum, book) => sum + book.recruits, 0),
    accepted.length,
  );
  assert.equal(
    boards.reduce((sum, book) => sum + book.departures, 0),
    0,
  );
  const fresh = structuredClone(rows);
  musterUnions(fresh, first + 1, [open], new Set());
  assert.deepEqual(politics(fresh), boards);
  assert.deepEqual(
    fresh.map((row, id) => unionName(id, row)),
    rows.map((row, id) => unionName(id, row)),
  );
});

test('rivals compete on earned results and only settled deployments count toward a shared objective', () => {
  const rows = startWatch();
  musterUnions(rows, first, [open], new Set());
  const groups = politics(rows)
    .filter((book) => foundryOf(book.leader) === foundryOf(0))
    .slice(0, 2);
  for (const book of groups) {
    const pilot = rows[book.leader]!;
    pilot.front = open.region;
    pilot.acted = first;
  }
  rememberUnions(rows, first, groupOf);
  for (const row of rows) {
    const board = row.society?.council;
    if (board) {
      board.review = first + 1;
      board.until = first + 1;
    }
  }
  const hour = first + 1;
  const prior = politics(rows).find((book) => book.key === groups[0]!.key)!;
  musterUnions(rows, hour, [open], new Set());
  const members = rows.filter((_row, id) => groupOf(id) === prior.key);
  assert.match(unionBulletin(members[0]!, hour, 'union rival')!.text, new RegExp(groups[1]!.key));
  for (const row of members.slice(0, 2)) {
    assert.ok(rallyInterest(row, hour) > 0);
    assert.ok(unionWeight(row, hour, open.region) > 0);
    row.front = open.region;
    row.acted = hour;
  }
  members[1]!.losses = 1;
  members[2]!.temper!.goal = 'Regroup';
  assert.equal(rallyInterest(members[2]!, hour), 0);
  rememberUnions(rows, hour, groupOf);
  rememberUnions(rows, hour, groupOf);
  const after = politics(rows).find((book) => book.key === prior.key)!;
  assert.equal(after.coordinated - prior.coordinated, 1);
  assert.equal(after.deployments - prior.deployments, 2);
  assert.equal(after.victories - prior.victories, 1);
  assert.equal(after.rival, groups[1]!.key);
  musterUnions(rows, hour + 1, [{ ...open, opened: hour + 1 }], new Set());
  assert.equal(rallyInterest(members[0]!, hour + 1), 0);
  assert.equal(unionBulletin(members[0]!, hour + 1, 'union offensive')?.text, 'No Union orders right now.');
});

test('the live watch routes volunteers to an open objective through normal dispatch', () => {
  const rows = roster();
  for (const row of rows) {
    const board = row.society?.council;
    if (board) {
      board.review = first + 1;
      board.until = first + 1;
    }
  }
  const hour = first + 1;
  musterUnions(rows, hour, [open], new Set());
  // Isolate the order's effect on destination scoring by comparing a copy
  // with the same service record but no link to a live Union.
  const options = fronts.filter((front) => !isContest(front));
  assert.ok(
    rows.some(
      (row, id) =>
        posting(id, hour, options, '', structuredClone(row))?.region !== open.region &&
        posting(id, hour, options, '', row)?.region === open.region,
    ),
  );
  advance(rows, hour, [open], new Set());
  const boards = politics(rows);
  const flights = rows.filter((row) => row.acted === hour && row.front === open.region);
  assert.ok(flights.length > 0);
  assert.equal(
    boards.reduce((sum, book) => sum + book.deployments, 0),
    flights.length,
  );
  assert.ok(boards.some((book) => book.coordinated > 0));
});

test('a Court reply names the elected leader and follows the same mute rules as its speaker', async () => {
  const {
    ask,
    named,
    clock,
    deps: { database },
  } = accounts();
  const token = await named('Anna');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  await stay(database, 1, [{ account: id, network: id, slot: 0 }], [id], clock.now);
  const chat = async (extra: object = {}) => {
    const body = { channel: 'court', radio: true, ...extra };
    return readChatFeed((await ask('POST', '/v1/chat', { token, body })).body)!;
  };
  const { scope } = await chat();
  const court = (await watch(database, id, clock.now, false)).court;
  const speaker = court.find((pilot) => pilot.union)!;
  await chat({ scope, text: speaker.name + ', who leads your union?' });
  clock.now += 9000;
  const feed = await chat();
  const reply = feed.lines.at(-1)!;
  assert.ok(reply.pilot);
  const rows = await population(database, clock.now);
  const index = Number(reply.pilot.slice(1));
  const book = politics(rows).find((book) => book.key === unionName(index, rows[index]!))!;
  assert.equal(reply.pilot, speaker.id);
  const { state } = await snapshot(database, clock.now);
  assert.equal(speaker.union, state.unions[book.key]!.name + ' [' + book.key + ']');
  assert.equal(reply.text, nameOf(book.leader) + ' leads ' + speaker.union + '.');
  const body = { ask: 'watch', name: 'mute:p' + book.leader };
  assert.equal((await ask('POST', '/v1/social/ask', { token, body })).status, 200);
  assert.equal((await chat()).lines.length, 1);
});
