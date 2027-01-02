import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settled } from 'node:timers/promises';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { SocialLink, tiesOf } from '../net/socialLink.ts';
import type { MenuSaid, Paused } from '../platform/messages.ts';
import { soloRoster, type SocialSnapshot } from '../platform/social.ts';
import { FriendsDesk, withTies } from './friendsDesk.ts';

const DECK = soloRoster('Kestrel', 'orbit', 'Iron Vow');
const REY = { id: '@Rey', name: 'Harrow', level: 1, online: true };
const CITY: SocialSnapshot = {
  ...soloRoster('Kestrel', 'space', 'Sol Court'),
  game: [{ id: 'self', name: 'Kestrel', online: true }, REY, { id: '#4', name: 'Tor', online: true, guest: true }],
};
const rey = (city: 'open' | 'full' | null, online = true) => ({ name: 'Rey', online, city });

test('the Friends column holds who waits for an answer, the Company, friends, and those asked or blocked, once each', () => {
  const ties = tiesOf({
    username: 'Kes',
    friends: [rey('open')],
    asking: ['Cal'],
    asked: ['Sol'],
    company: { leader: 'Kes', members: [rey('open'), { name: 'Ada', online: false, city: null }] },
    invites: ['Cal'],
    blocked: ['Vex'],
  });
  const { friends, leads, account } = withTies(DECK, ties, true);
  assert.deepEqual([account, leads], ['named', true]);
  const told = friends.map(({ name, friend, asking, inviting, company, requested, blocked, join }) => [
    name,
    ...Object.entries({ friend, asking, inviting, company, requested, blocked, join })
      .filter(([, value]) => value)
      .map(([key]) => key),
  ]);
  assert.deepEqual(told, [
    ['Cal', 'asking', 'inviting'],
    ['Rey', 'friend', 'company', 'join'],
    ['Ada', 'company'],
    ['Sol', 'requested'],
    ['Vex', 'blocked'],
  ]);
});

test('a friend can be joined where their city has a place and the commander may go down', () => {
  const joinOf = (city: 'open' | 'full' | null, visits: boolean) =>
    withTies(DECK, tiesOf({ username: 'Kes', friends: [rey(city)] }), visits).friends[0]?.join;
  assert.deepEqual(
    [joinOf('open', true), joinOf('open', false), joinOf('full', true), joinOf(null, true)],
    ['public', undefined, 'full', undefined],
  );
});

test('those in the same city are marked with their ties, and one there is online whatever the accounts last said', () => {
  const ties = tiesOf({
    username: 'Kes',
    friends: [rey(null, false)],
    company: { leader: 'Rey', members: [rey(null)] },
  });
  const { game, friends } = withTies(CITY, ties, true);
  assert.deepEqual([game[1]?.company, game[2]?.company], [true, undefined]);
  assert.deepEqual([friends[0]?.online, friends[0]?.location], [true, 'Sol Court']);
  assert.equal(withTies(CITY, tiesOf({ username: null }), true).account, 'guest');
  assert.equal(withTies(CITY, null, true), CITY);
});

/** The pause menu, as far as the desk reads it. */
const paused = (context: NonNullable<Paused['context']>, social?: SocialSnapshot) =>
  ({ kind: 'paused', alias: 'Kestrel', context, ...(social && { social }) }) as Paused;

/** A desk over accounts that answer with `body`, or refuse in words. */
function desk(body: Record<string, unknown>) {
  const told: MenuSaid[] = [];
  const visits: string[] = [];
  const asked: unknown[] = [];
  const state = { body: body as Record<string, unknown> | string | null, canVisit: true };
  const social = (ask?: object) => {
    if (ask) asked.push(ask);
    return state.body === null ? Promise.reject(new Error('down')) : Promise.resolve(state.body);
  };
  const link = new SocialLink({ social }, new HandClock());
  const friends = new FriendsDesk(link, {
    menus: (said) => told.push(said),
    canVisit: () => state.canVisit,
    visit: (name) => visits.push(name),
  });
  return { friends, told, visits, asked, state, link };
}

test('the pause menu opens with the last ties, reads them again, and is told once as they or the city change', async () => {
  const { friends, told, state } = desk({ username: 'Kes', friends: [rey(null)] });
  const intro = paused('intro');
  assert.equal(friends.opens(intro), intro, 'the intro has no Social tab');
  const opened = friends.opens(paused('vessel', DECK));
  assert.equal(opened.social?.account, undefined);
  assert.deepEqual(told, [{ kind: 'news', text: '' }], 'news on screen gives way to the menu');
  await settled();
  friends.frame('open', null);
  friends.frame('open', null);
  const rosters = () => told.flatMap((said) => (said.kind === 'roster' ? [said.social] : []));
  assert.deepEqual(
    rosters().map(({ friends }) => friends.map(({ name }) => name)),
    [['Rey']],
  );
  friends.frame('open', CITY);
  friends.frame('open', { ...CITY });
  assert.equal(rosters().length, 2);
  state.canVisit = false;
  friends.frame('open', CITY);
  assert.equal(rosters().length, 3);
});

test('what the Social tab asks is done and answered, the refusal in words, and every other choice goes on', async () => {
  const { friends, told, visits, asked, state } = desk({ username: 'Kes', asked: ['Rey'] });
  friends.opens(paused('vessel', DECK));
  friends.frame('open', null);
  const rest = friends.take([
    { kind: 'click' },
    { kind: 'social', ask: 1, action: 'request', id: '@Rey' },
    { kind: 'social', ask: 2, action: 'join', id: '@Rey' },
  ]);
  assert.deepEqual([rest, visits], [[{ kind: 'click' }], ['Rey']]);
  await settled();
  assert.deepEqual(asked, [{ ask: 'request', name: 'Rey' }]);
  const answers = () => told.flatMap((said) => (said.kind === 'socialAnswer' ? [[said.ask, said.refused]] : []));
  assert.deepEqual(answers(), [
    [2, null],
    [1, null],
  ]);
  assert.equal(told.findIndex(({ kind }) => kind === 'roster') < told.length - 1, true, 'the tab is told first');
  state.body = 'No player has that username.';
  state.canVisit = false;
  friends.take([
    { kind: 'social', ask: 3, action: 'invite', id: '@Nobody' },
    { kind: 'social', ask: 4, action: 'join', id: '@Rey' },
  ]);
  await settled();
  state.body = null;
  friends.take([{ kind: 'social', ask: 5, action: 'block', id: '@Rey' }]);
  await settled();
  const refusals = new Map(answers() as [number, string | null][]);
  assert.equal(refusals.get(3), 'No player has that username.');
  assert.equal(refusals.get(4), 'Board your vessel at Raum first.');
  assert.ok(refusals.get(5));
});

test('AI targets pass through the social worker intact without being interpreted as human usernames', async () => {
  const { friends, told, asked } = desk({ username: 'Kes' });
  friends.take([{ kind: 'social', ask: 2, action: 'watch', id: 'friend:p2' }]);
  await settled();
  assert.deepEqual(asked, [{ ask: 'watch', name: 'friend:p2' }]);
  assert.deepEqual(told, [{ kind: 'socialAnswer', ask: 2, refused: null }]);
});

test('an invitation is news once, held until the player can open the menu, and none if they saw it there', async () => {
  const { friends, told, state } = desk({ username: 'Kes', invites: ['Rey'] });
  const news = () => told.flatMap((said) => (said.kind === 'news' ? [said.text] : []));
  const heard = async (body: Record<string, unknown>) => {
    state.body = body;
    friends.take([{ kind: 'social', ask: 1, action: 'invite', id: '@Any' }]);
    await settled();
  };
  await heard({ username: 'Kes', invites: ['Rey'] });
  friends.frame('cannot', null);
  assert.deepEqual(news(), []);
  friends.frame('can', null);
  friends.frame('can', null);
  assert.deepEqual(news(), ['Rey invites you to their Company: pause and open Social.']);
  await heard({ username: 'Kes', invites: ['Rey'], asking: ['Cal', 'Sol'] });
  friends.frame('can', null);
  assert.equal(news()[1], '2 requests await your answer: pause and open Social.');
  await heard({ username: 'Kes', asking: ['Cal', 'Sol', 'Ada'] });
  friends.frame('open', null);
  friends.frame('can', null);
  await heard({ username: 'Kes', asking: ['Vex'] });
  friends.frame('cannot', null);
  await heard({ username: 'Kes' });
  friends.frame('can', null);
  assert.equal(news().length, 2, 'seen in the menu, or withdrawn before it could be shown');
});

test('Social announces only new requests and withdraws resolved ones without replaying the rest', async () => {
  const { friends, told, state, link } = desk({});
  const poll = async (body: object, can = true) => {
    state.body = { username: 'Kes', ...body };
    await link.ask();
    friends.frame(can ? 'can' : 'cannot', null);
    return told.splice(0);
  };
  const company = { action: 'company', name: 'Rey' };
  const friend = { action: 'friend', name: 'Rey' };
  const clear = { kind: 'amendNews', slot: 'social', player: null };
  const both = { invites: ['Rey'], asking: ['Rey'] };
  assert.deepEqual(await poll({ invites: ['Rey', 'Cal'] }, false), []);
  assert.deepEqual(await poll(both), [
    {
      kind: 'news',
      text: '2 requests await your answer: pause and open Social.',
      player: { kind: 'social', requests: [company, friend] },
    },
  ]);
  assert.deepEqual(await poll(both), []);
  assert.deepEqual(await poll({ asking: ['Rey'] }, false), [
    { kind: 'amendNews', slot: 'social', player: { kind: 'social', requests: [friend] } },
  ]);
  const single = {
    kind: 'news',
    text: 'Rey invites you to their Company: pause and open Social.',
    player: { kind: 'social', requests: [company] },
  };
  assert.deepEqual(await poll(both), [single]);
  assert.deepEqual(await poll({ username: 'Sol', invites: ['Rey'] }), [clear, single]);
  assert.deepEqual(await poll({ username: 'Sol', invites: ['Rey'], blocked: ['Rey'] }), [clear]);
  assert.deepEqual(await poll({}), []);
});

test('Group Finder interest and permitted watch invitations keep their distinct actions', async () => {
  const pilot = {
    ...{ id: 'p7', name: 'Pike', seed: 1, level: 2, pledge: 'Dorset', vessel: 'Iron Dawn', role: 'Medic' },
    ...{ trait: 'Careful', union: '', task: '', planet: 'Raum', online: true, sorties: 4 },
    ...{ wins: 2, modules: 0, kit: 0, wing: '', listing: '', bond: 'none', assigned: false, invited: true },
    ...{ shared: 0, line: '', muted: false, auxiliary: false },
  };
  const contacts = [
    pilot,
    { ...pilot, id: 'p8', name: 'Cal', muted: true },
    { ...pilot, id: 'p9', name: 'Sol', bond: 'blocked' },
  ];
  const watch = {
    ...{ now: 1, planet: 'Raum', union: '', note: '', court: [], orbit: [], party: [], contacts },
    ...{ fill: false, invites: true, radio: true, leader: true },
  };
  const post = { name: 'Kes', mode: 1, difficulty: 1, seats: 2, interested: false };
  const board = { canPost: true, hardest: 1, notices: [post], volunteers: ['Rey'] };
  const { friends, told, state, link } = desk({ username: 'Kes', watch, board });
  link.watchCourt(true);
  await settled();
  friends.frame('can', CITY);
  const volunteer = { action: 'volunteer', name: 'Rey' };
  const first = told[0];
  assert.ok(first?.kind === 'news');
  assert.deepEqual(first.player, {
    kind: 'social',
    requests: [volunteer, { action: 'deploy', name: 'Pike', pilot: 'p7' }],
  });
  state.body = { username: 'Kes', watch: { ...watch, invites: false }, board };
  await link.ask();
  friends.frame('can', CITY);
  assert.deepEqual(told.slice(1), [
    { kind: 'amendNews', slot: 'social', player: { kind: 'social', requests: [volunteer] } },
  ]);
});

test('a player and Watch commander can ask with the same name and withdraw independently', async () => {
  const contact = {
    id: 'p7',
    name: 'Pike',
    seed: 1,
    level: 2,
    pledge: 'Dorset',
    vessel: 'Iron Dawn',
    role: 'Medic',
    trait: 'Careful',
    union: '',
    task: '',
    planet: 'Raum',
    online: true,
    sorties: 4,
    wins: 2,
    modules: 0,
    kit: 0,
    wing: '',
    listing: '',
    bond: 'request',
    assigned: false,
    invited: false,
    shared: 0,
    line: '',
    muted: false,
    auxiliary: false,
  };
  const watch = {
    now: 1,
    planet: 'Raum',
    union: '',
    note: '',
    court: [],
    orbit: [],
    party: [],
    contacts: [contact],
    fill: false,
    invites: true,
    radio: true,
    leader: true,
  };
  const body = { username: 'Kes', asking: ['Pike'], watch };
  const { friends, told, state, link } = desk(body);
  await link.ask();
  friends.frame('can', CITY);
  const player = { action: 'friend', name: 'Pike' };
  const initial = told[0];
  assert.ok(initial?.kind === 'news');
  assert.deepEqual(initial.player, { kind: 'social', requests: [player, { ...player, pilot: 'p7' }] });
  state.body = { ...body, watch: { ...watch, contacts: [] } };
  await link.ask();
  friends.frame('can', CITY);
  assert.deepEqual(told[1], { kind: 'amendNews', slot: 'social', player: { kind: 'social', requests: [player] } });
});

test('Court departure notices and private replies follow the current room roster', async () => {
  const row = { name: 'Rey', mode: 1, difficulty: 1, seats: 2, interested: false };
  const board = { canPost: true, hardest: 1, notices: [row, { ...row, name: 'Gone' }], volunteers: [] };
  const inspected = { name: 'Rey', faction: 'Jovian Syndicate', missions: 7, wins: 4, kills: 25, rescues: 3 };
  const ties = tiesOf({ username: 'Kes', board, inspected });
  const here = withTies(CITY, ties, true);
  assert.deepEqual(here.departures?.notices, [row]);
  assert.deepEqual(here.game[1]?.service, inspected);
  assert.equal(withTies(CITY, { ...ties, blocked: ['Rey'] }, true).game[1]?.service, undefined);
  assert.deepEqual(withTies(DECK, ties, true).departures?.notices, []);
  assert.deepEqual(withTies({ ...CITY, place: 'orbit' }, ties, true).departures?.notices, [row]);
  const { friends, asked, told } = desk({ username: 'Kes', board, inspected });
  friends.opens(paused('city', CITY));
  await settled();
  friends.frame('open', CITY);
  friends.take([{ kind: 'social', action: 'inspect', ask: 1, id: '@Rey' }]);
  await settled();
  assert.deepEqual(asked, [
    { ask: 'court', name: '' },
    { ask: 'court', name: 'Rey' },
  ]);
  assert.ok(told.some((said) => said.kind === 'roster' && said.social.game[1]?.service?.missions === 7));
});

test('friends and Company carry validated Union tags separately from account identity', () => {
  const ties = tiesOf({
    username: 'Kes',
    friends: [
      { ...rey('open'), tag: 'HARB' },
      { name: 'Emil', tag: 'x><z' },
    ],
    company: { leader: 'Kes', members: [{ name: 'Kai', online: true, tag: 'WAVE' }] },
  });
  assert.deepEqual(
    withTies(DECK, ties, true).friends.map(({ name, tag, id }) => [name, tag, id]),
    [
      ['Kai', 'WAVE', '@Kai'],
      ['Rey', 'HARB', '@Rey'],
      ['Emil', undefined, '@Emil'],
    ],
  );
});

test('a vessel card reads the nearby record without surfacing the terminal and leaves as self only', async () => {
  const { friends, told, asked, state } = desk({ username: 'Kes', company: { leader: 'Rey', members: [rey(null)] } });
  const vessel = { ...CITY, place: 'orbit' as const };
  friends.opens(paused('vessel', vessel));
  await settled();
  friends.frame('open', vessel);
  const board = { canPost: true, hardest: 1, notices: [], volunteers: [] };
  const inspected = { name: 'Rey', faction: 'Jovian Syndicate', missions: 7, wins: 4, kills: 25, rescues: 3 };
  state.body = { username: 'Kes', board, inspected };
  friends.take([{ kind: 'social', action: 'inspect', ask: 1, id: '@Rey' }]);
  await settled();
  const roster = () => told.flatMap((said) => (said.kind === 'roster' ? [said.social] : [])).at(-1)!;
  assert.deepEqual(asked, [{ ask: 'court', name: 'Rey' }]);
  assert.equal(roster().departures, undefined);
  assert.deepEqual(roster().game[1]?.service, inspected);
  friends.take([{ kind: 'social', action: 'inspect', ask: 2, id: '' }]);
  await settled();
  assert.equal(roster().game[1]?.service, undefined);
  friends.take([{ kind: 'social', action: 'leave', ask: 3, id: '@Rey' }]);
  assert.ok(told.some((said) => said.kind === 'socialAnswer' && said.ask === 3 && said.refused));
  friends.take([{ kind: 'social', action: 'leave', ask: 4, id: vessel.selfId }]);
  await settled();
  assert.deepEqual(asked, [
    { ask: 'court', name: 'Rey' },
    { ask: 'leave', name: '' },
  ]);
});
