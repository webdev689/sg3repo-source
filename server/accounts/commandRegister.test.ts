// The pilots' Union boards, sitting on the Unions a player sees in the hall.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { takingCalls } from '../../shared/commanders.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { planetName } from '../../shared/union/catalog.ts';
import { advance as decide } from '../../shared/union/pilots.ts';
import { act } from '../../shared/union/registry.ts';
import { createRegistry, register as enlist } from '../../shared/union/state.ts';
import type { UnionView } from '../../shared/union/types.ts';
import { begin } from '../../shared/war/war.ts';
import { accounts } from './accountsForTests.ts';
import { foundryOf, groupOf, nameOf } from './commandNames.ts';
import { pilot, population, startWatch } from './commandPopulation.ts';
import { musterUnions, politics, rallyInterest, rememberUnions, unionBulletin, unionName } from './commandSociety.ts';
import { watch } from './commandWatch.ts';
import { HOUR } from './limits.ts';
import { stay } from './places.ts';
import { keepSave } from './saves.ts';
import { pagesFor, snapshot } from './unionStore.ts';
import { enroll } from './unionWatch.ts';

const first = 500000;
const fronts = begin(first).fronts;
const open = { ...fronts.find((front) => front.attacker === null)!, opened: first, ends: null };

// Three weeks of the public register's own daily rounds, then the first hour the boards sit on it.
function registered() {
  const rows = startWatch();
  const day = Math.floor(first / 24);
  const register = createRegistry(day - 21);
  for (let turn = day - 21; turn <= day; turn++) {
    enroll(register, rows);
    decide(register, turn, turn === day - 21);
  }
  enroll(register, rows);
  const sit = (hour: number) => {
    musterUnions(rows, hour, [open], new Set(), register);
    rememberUnions(rows, hour, groupOf);
  };
  sit(first);
  return { rows, register, sit };
}

test('with the public register open, its leaders hold the boards and its roster is the only roster', () => {
  const { rows, register, sit } = registered();
  const boards = politics(rows);
  assert.deepEqual(boards.map((board) => board.key).sort(), Object.keys(register.unions).sort());
  for (const { key, leader, members } of boards) {
    assert.equal(register.unions[key]!.leader, 'p' + leader);
    assert.equal(register.unions[key]!.size, members);
  }
  // A better record wins the weekly review. The office passes to an officer, in the register too.
  const house = Object.values(register.unions).find((one) =>
    one.ids.some((id) => register.members[id]!.rank === 'Officer'),
  )!;
  const officer = Number(house.ids.find((id) => register.members[id]!.rank === 'Officer')!.slice(1));
  const star = Number(house.ids.find((id) => register.members[id]!.rank === 'Member')!.slice(1));
  const old = Number(house.leader.slice(1));
  rows[officer]!.wins = 160;
  rows[star]!.wins = 160;
  rows[old]!.temper!.reputation = 0;
  const week = first + 24 * 7;
  for (const row of rows) row.session = [week, week, 0, 0];
  for (const person of Object.values(register.members)) person.seen = register.day;
  sit(week);
  assert.equal(house.leader, 'p' + officer);
  assert.equal(politics(rows).find((board) => board.key === house.tag)!.leader, officer);
  assert.equal(register.members['p' + star]!.rank, 'Member');
  // A player in the chair answers to no board, and their Union takes no orders from one.
  const player = enlist(register, { id: 'anna', name: 'Anna', foundry: house.foundry, ai: false, credits: 0 });
  player.tag = house.tag;
  house.ids.push(player.id);
  house.size++;
  act(register, house.leader, { type: 'transfer', id: player.id });
  sit(week + 1);
  assert.ok(!politics(rows).some((board) => board.key === house.tag));
  assert.equal(rallyInterest(rows[officer]!, week + 1), 0);
  assert.equal(unionBulletin(rows[officer]!, week + 1, 'who leads your union'), undefined);
});

test('a dispute moves a pilot in the public register, by its rules and at no cost', () => {
  const { rows, register, sit } = registered();
  const house = Object.values(register.unions).find(
    (one) =>
      one.size > 8 &&
      Object.values(register.unions).filter((other) => other.foundry === one.foundry && other.size < 18).length > 2,
  )!;
  const index = Number(house.ids.find((id) => register.members[id]!.rank === 'Member')!.slice(1));
  const member = register.members['p' + index]!;
  const pilot = rows[index]!;
  const { bank } = pilot;
  const upset = (hour: number) => {
    pilot.temper!.loyalty = 1;
    pilot.membership = [4 * (Math.floor(index / 4) % 4), 0, 10];
    pilot.session = [hour - 1, hour - 1, 0, 0];
    sit(hour);
  };
  member.joined = register.day - 3;
  upset(first + 1);
  assert.equal(member.tag, house.tag, 'a week in the posting first');
  member.joined = register.day - 30;
  upset(first + 2);
  assert.notEqual(member.tag, house.tag);
  assert.equal(pilot.union, member.tag);
  assert.equal(unionName(index, pilot), member.tag);
  assert.ok(register.unions[member.tag]!.ids.includes(member.id) && !house.ids.includes(member.id));
  assert.equal(foundryOf(Number(register.unions[member.tag]!.leader.slice(1))), foundryOf(index));
  assert.deepEqual([pilot.bank, member.credits], [bank, bank]);
});

test('a rivalry or a rally in the public register is the one a board keeps and speaks of', () => {
  const { rows, register, sit } = registered();
  const house = Object.values(register.unions)[0]!;
  const title = (tag: string) => register.unions[tag]!.name + ' [' + tag + ']';
  const near = Object.values(register.unions).filter((one) => one !== house && one.foundry === house.foundry);
  const speaker = rows[Number(house.leader.slice(1))]!;
  const say = (hour: number, line: string) => unionBulletin(speaker, hour, line, register)!.text;
  for (const row of rows) if (row.society?.council) row.society.council.prestige = 10;
  sit(first + 1);
  const chosen = politics(rows).find((board) => board.key === house.tag)!.rival;
  assert.ok(chosen && near.some((one) => one.tag === chosen));
  assert.equal(
    say(first + 1, 'who is your rival'),
    title(house.tag) + ' is out to beat ' + title(chosen) + ' this week.',
  );
  // An ally is no rival. Someone else is, or nobody for now.
  act(register, house.leader, { type: 'ally', tag: chosen });
  act(register, register.unions[chosen]!.leader, { type: 'ally', tag: house.tag });
  assert.equal(say(first + 1, 'who is your rival'), 'We haven’t picked a rival yet.');
  sit(first + 2);
  assert.notEqual(politics(rows).find((board) => board.key === house.tag)!.rival, chosen);
  // An officer declares one in the hall. The board follows, and is right before it next sits.
  const declared = near.find((one) => one.tag !== chosen)!.tag;
  act(register, house.leader, { type: 'rival', tag: declared });
  const line = title(house.tag) + ' is out to beat ' + title(declared) + ' this week.';
  assert.equal(say(first + 2, 'who is your rival'), line);
  sit(first + 3);
  assert.equal(politics(rows).find((board) => board.key === house.tag)!.rival, declared);
  assert.equal(say(first + 3, 'who is your rival'), line);
  // Until a rally is called, the hall shows none: the board's own plan is where they are heading.
  assert.equal(house.goal, '');
  const plan = politics(rows).find((board) => board.target)!;
  const chair = rows[Number(register.unions[plan.key]!.leader.slice(1))]!;
  assert.match(unionBulletin(chair, first + 3, 'any union orders', register)!.text, / is heading for /);
  // A rally called in the hall sends the board's own to that planet, or nowhere.
  const planet = open.region.split('/')[0]!;
  for (const goal of [planet === 'raum' ? 'tern' : 'raum', planet]) {
    act(register, house.leader, { type: 'rally', planet: goal });
    assert.match(say(first + 3, 'any union orders'), new RegExp(' is rallying at ' + planetName(goal) + '\\b'));
  }
  act(register, house.leader, { type: 'rally', planet: planet === 'raum' ? 'tern' : 'raum' });
  for (let hour = first + 4; hour < first + 40; hour++) sit(hour);
  assert.equal(politics(rows).find((board) => board.key === house.tag)!.target, '');
  assert.ok(politics(rows).some((board) => board.target === open.region));
});

test('a commander names the leader and the Union a player’s own Union screen shows, before and after the hour', async () => {
  const { ask, named, clock, deps } = accounts();
  const { database } = deps;
  clock.now = now;
  const token = await named('Anna');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = { alias: 'Anna', cleared: true, pledge: 'Jovian', intro: { seed: 9, kills: 3, vessel: 'Bright Star' } };
  await keepSave(database, id, savedGame(0), JSON.stringify(save), now, true);
  const arrive = () => stay(database, 1, [{ account: id, network: id, slot: 0 }], [id], clock.now);
  const screen = async () => (await ask('POST', '/v1/union', { token, body: { slot: 0 } })).body['view'] as UnionView;
  const chat = async (extra: object = {}) =>
    readChatFeed((await ask('POST', '/v1/chat', { token, body: { channel: 'court', radio: true, ...extra } })).body)!;
  // Sol Court's visitors change by the minute, so ask one who is there now.
  const answer = async (fits: (id: string) => boolean) => {
    await arrive();
    const { court } = await watch(database, id, clock.now, false);
    const speaker = court.find((person) => takingCalls(person) && fits(person.id))!;
    const { scope } = await chat();
    await chat({ scope, text: speaker.name + ', who leads your union?' });
    clock.now += 9000;
    const { pilot: who, text } = (await chat()).lines.at(-1)!;
    assert.equal(who, speaker.id);
    clock.now += 120000;
    return text;
  };
  const shown = (view: UnionView, tag: string) => {
    const house = view.directory.find((one) => one.tag === tag)!;
    return { title: house.name + ' [' + tag + ']', leader: view.people.find((one) => one.id === house.leader)!.name };
  };
  await arrive();
  const { court } = await watch(database, id, clock.now, false);
  const world = await snapshot(database, clock.now);
  const { members, unions } = world.state;
  // The register changes while the watch is not yet an hour old: a new leader, and members who transfer in.
  const house = unions[court.map((person) => members[person.id]!.tag).find(Boolean)!]!;
  const old = house.leader;
  act(world.state, old, { type: 'transfer', id: house.ids.find((one) => one !== old)! });
  const movers = Object.values(members).filter(
    (one) => one.tag && one.tag !== house.tag && one.rank === 'Member' && court.some((person) => person.id === one.id),
  );
  for (const mover of movers) {
    act(world.state, house.leader, { type: 'invite', id: mover.id });
    act(world.state, mover.id, { type: 'accept', tag: house.tag });
  }
  await database.batch([
    database.prepare("UPDATE union_clock SET stamp='between',revision=revision+1"),
    ...pagesFor(database, world, 'between'),
  ]);
  let view = await screen();
  const { title, leader } = shown(view, house.tag);
  assert.notEqual(leader, nameOf(Number(old.slice(1))));
  const moved = (one: string) => movers.some((mover) => mover.id === one);
  assert.equal(await answer((one) => house.ids.includes(one) && !moved(one)), leader + ' leads ' + title + '.');
  assert.equal((await answer(moved)).split('. ')[0], 'I’m with ' + title);
  assert.equal(await answer((one) => !members[one]!.tag), 'I’m independent. I’m open to hearing from a Union.');
  // The next hour's boards, cards and answers all start from that register.
  clock.now = now + HOUR;
  const rows = await population(database, clock.now);
  view = await screen();
  for (const board of politics(rows)) assert.equal(nameOf(board.leader), shown(view, board.key).leader);
  for (const person of view.people.filter((one) => one.ai)) {
    const index = Number(person.id.slice(1));
    assert.equal(unionName(index, rows[index]!), person.tag);
    assert.equal(pilot(index, rows[index]!, clock.now).union, person.tag);
  }
});
