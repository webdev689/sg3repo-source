import assert from 'node:assert/strict';
import { test } from 'node:test';
import { socialMore, socialOptions, socialView, soloRoster, type SocialPlayer } from '../platform/social.ts';
import { noTitle } from '../../../shared/crew/titles.ts';
import { founderGlyph } from '../../../shared/crew/marketBanners.ts';
import { titleList } from './titleBand.ts';
import { departureBoard, handleNotice, newNotice } from './departureBoard.ts';
import { equippedRoster, groupList, groupHeading, playerDetails, socialPanel } from './socialPanel.ts';

const home = soloRoster('Mercer', 'mission', 'Raum Relay');
const online: SocialPlayer = { id: '1', name: 'Kite', glyph: 12, online: true, location: 'Sol Court', join: 'public' };
const offline: SocialPlayer = { ...online, id: '2', name: 'Corvus', online: false };

test('a present friend keeps their username and shows the same verified glyph in both columns', () => {
  const friend = { id: '@Rey', name: 'Rey', online: true, company: true };
  const entry = { ...home, friends: [friend, { ...friend, id: '@Rook', name: 'Rook' }] };
  const game = [{ ...friend, name: 'Rook', glyph: founderGlyph, busy: true, level: 15 }];
  const current = equippedRoster({ ...entry, game });
  assert.deepEqual(
    current.friends.map(({ name, glyph }) => [name, glyph]),
    [
      ['Rey', founderGlyph],
      ['Rook', undefined],
    ],
  );
  for (const group of ['game', 'friends'] as const) assert.match(groupList(current, group), /Founder banner/);
  assert.match(playerDetails(current, '@Rey', true, null, ''), /In menu/);
  assert.doesNotMatch(groupList(equippedRoster(entry), 'friends'), /Founder banner/);
});

test('a vessel name cannot claim the tint of an earned title or be hidden as the unequip label', () => {
  for (const vessel of ['Signal Keeper', 'No title']) {
    const data = equippedRoster({ ...home, game: [{ ...online, vessel }] });
    for (const list of [groupList(data, 'game'), playerDetails(data, online.id, true, null, '')]) {
      assert.ok(list.includes(vessel));
      assert.doesNotMatch(list, /ccRibbon/);
    }
  }
});

test('Game and Union follow the equipped Commander, even when clearing a stale host title', () => {
  const self = { id: home.selfId, name: 'Mercer', online: true, title: 'Night Watch', glyph: 0 };
  const entry = { ...home, game: [self, online], union: [self, online] };
  const titles = titleList({ online: true, record: { earned: [9], tasks: {} } });
  const banner = { earned: [7], selected: 7 };
  titles.select(9);
  const dressed = equippedRoster(entry, banner, titles);
  assert.match(groupList(dressed, 'game'), /Signal Keeper/);
  titles.select(noTitle);
  const cleared = equippedRoster(entry, banner, titles);
  assert.doesNotMatch(groupList(cleared, 'game'), /Night Watch|Signal Keeper/);
  for (const group of ['game', 'union'] as const) {
    assert.match(groupList(cleared, group), /Wyrm banner/);
    assert.equal(cleared[group]?.[1]?.glyph, online.glyph);
  }
  assert.match(groupList(equippedRoster(entry), 'game'), /Night Watch/);
  assert.match(groupList(equippedRoster(entry), 'union'), /Oathwing banner/);
  assert.equal(equippedRoster(home, banner, titles).union, undefined);
});

test('Game is instance membership, without NPC squad slots, duplicates or offline accounts', () => {
  const bot = { ...online, id: 'bot', kind: 'AI' };
  const roster = socialView({ ...home, game: [bot, online, ...home.game, offline, online], friends: home.game });
  assert.deepEqual(
    roster.game.map((member) => member.id),
    ['self', '1'],
  );
  assert.equal(roster.friends.length, 0);
  assert.match(groupHeading(roster, 'game'), /2 players/);
  const html = groupList(roster, 'game');
  assert.equal(html.match(/data-player=/gu)?.length, 1);
  assert.match(html, /White Hart banner/);
  assert.match(html, /data-self/);
  assert.equal(socialOptions(roster, '1', true).join, 'In your game');
  for (const key of ['self', 'bot', '2', 'missing'])
    assert.ok(Object.values(socialOptions(roster, key, true)).every(Boolean));
});

test('Union registry is reachable alongside the Group Finder and supports offline members just like Friends', () => {
  assert.equal(socialPanel().match(/data-group=/gu)?.length, 3);
  assert.match(groupList(socialView(home), 'union'), /Union registry/);
  assert.match(socialPanel(), /data-group="union"[\s\S]*soList[\s\S]*id="unionOpen"/);
  assert.match(groupList(socialView({ ...home, union: [] }), 'union'), /No Union members/);
  const roster = socialView({ ...home, friends: [offline, online], union: [offline, online] });
  for (const key of ['friends', 'union'] as const) {
    const html = groupList(roster, key);
    assert.match(groupHeading(roster, key), /1 \/ 2 online/);
    assert.match(html, /Kite[\s\S]*soOffline[\s\S]*Corvus[\s\S]*Offline/);
    assert.equal(roster[key]?.[1]?.location, '');
  }
  const details = playerDetails(roster, '2', true, null, '');
  assert.doesNotMatch(details, /Sol Court/);
  assert.equal(details.match(/ disabled/gu)?.length, 3);
});

test('Actions require current presence, host access and a join policy for that account', () => {
  const options = (change: Partial<SocialPlayer>, friend = false, connected = true) => {
    const member = { ...online, ...change };
    return socialOptions(socialView({ ...home, friends: friend ? [member] : [], union: [member] }), '1', connected);
  };
  assert.deepEqual(options({}), { request: '', invite: '', join: '' });
  assert.equal(options({ join: 'friends' }).join, 'Friends only');
  assert.equal(options({ join: 'friends' }, true).join, '');
  assert.equal(options({ join: 'private' }, true).join, 'Invite only');
  assert.equal(options({ join: 'full' }, true).join, 'Game full');
  assert.equal(options({}, true).request, 'Already friends');
  assert.equal(options({ company: true }).invite, 'In your Company');
  assert.equal(options({ requested: true }).request, 'Request sent');
  assert.equal(options({ invited: true }).invite, 'Invite sent');
  assert.ok(Object.values(options({}, true, false)).every(Boolean));
  const named = { id: '1', name: 'Star', online: true };
  assert.equal(socialOptions(socialView({ ...home, friends: [named] }), '1', true).join, 'Unavailable');
  const conflicting = socialView({
    ...home,
    friends: [online],
    union: [{ ...online, canInvite: false, join: 'private' }],
  });
  assert.ok(Object.values(socialOptions(conflicting, '1', true)).every(Boolean));
});

test('Display data cannot create markup or inject a banner preset', () => {
  const name = '<Sol> & "R"';
  const roster = socialView({ ...home, friends: [{ ...online, id: 'a"b', name, glyph: 110 }] });
  const html = groupList(roster, 'friends');
  assert.match(html, /Oathwing banner/);
  assert.match(html, /data-player="a&quot;b"/);
  assert.match(html, /&lt;Sol&gt; &amp; &quot;R&quot;/);
  assert.doesNotMatch(playerDetails(roster, 'a"b', true, null, '<message>'), /<message>|<Sol>/);
});

test('the Company precedes requests and only known absences are called offline', () => {
  const row = (id: string, change: Partial<SocialPlayer>) => ({ id: `@${id}`, name: id, online: false, ...change });
  const roster = socialView({
    ...home,
    friends: [
      row('Vex', { friend: false, blocked: true }),
      row('Sol', { friend: false, requested: true }),
      row('Ada', { friend: true }),
      row('Rey', { friend: true, online: true, location: 'Sol Court' }),
      row('Tor', { friend: false, company: true, online: true }),
      row('Cal', { friend: false, asking: true }),
      row('Eli', { friend: true, inviting: true }),
    ],
  });
  assert.deepEqual(
    roster.friends.map(({ name }) => name),
    ['Tor', 'Eli', 'Cal', 'Rey', 'Ada', 'Vex', 'Sol'],
  );
  assert.match(groupHeading(roster, 'friends'), /1 \/ 3 online/, 'friends only');
  const html = groupList(roster, 'friends').split('<button').slice(1);
  const says = ['Company · Online', 'Invites you to their Company', 'Wants to be friends', 'Sol Court'];
  for (const [index, words] of [...says, 'Offline', 'Blocked', 'Request sent'].entries())
    assert.match(html[index]!, new RegExp(`<small>${words}</small>`));
  assert.deepEqual(
    html.map((button) => button.includes('aria-label="Offline"')),
    [false, true, false, false, true, false, false],
  );
});

test('Game pins You then the Company by account, keeping titles and room order as membership changes', () => {
  const mate = { ...online, id: '@Rey', title: 'Signal Keeper' };
  const other = { ...online, id: '@Vex', inviting: true };
  const game = (company: boolean) =>
    equippedRoster({ ...home, game: [online, other, { ...mate, company }, ...home.game] });
  const current = game(true);
  assert.deepEqual(
    current.game.map(({ id }) => id),
    ['self', '@Rey', '1', '@Vex'],
  );
  const html = groupList(current, 'game');
  assert.equal(html.match(/soCompany/g)?.length, 1);
  assert.match(html, /soCompany" data-player="@Rey".*?Signal Keeper[\s\S]*?>Company<\/b>/);
  assert.match(playerDetails(current, mate.id, true, null, ''), /soHero soCompany/);
  const left = game(false);
  assert.deepEqual(
    left.game.map(({ id }) => id),
    ['self', '1', '@Vex', '@Rey'],
  );
  assert.doesNotMatch(groupList(left, 'game') + playerDetails(left, mate.id, true, null, ''), /soCompany/);
});

test('online and offline Company members outrank invitations without hiding pending actions', () => {
  const members = [
    { ...online, id: '@Eli', inviting: true },
    { ...offline, company: true, friend: false, asking: true },
    { ...online, company: true },
  ];
  const roster = equippedRoster({ ...home, account: 'named', friends: members, union: members });
  for (const key of ['friends', 'union'] as const) {
    assert.deepEqual(
      roster[key]?.map(({ id }) => id),
      ['1', '2', '@Eli'],
    );
    const rows = groupList(roster, key).split('<button').slice(1);
    assert.match(rows[0]!, /soCompany" data-player="1"/);
    assert.match(rows[1]!, /soCompany soWaits soOffline/);
    assert.match(rows[1]!, /Company · Wants to be friends/);
    assert.match(rows[1]!, /aria-label="Offline"/);
    assert.doesNotMatch(rows[2]!, /soCompany/);
  }
  assert.match(playerDetails(roster, '2', true, null, ''), /soHero soCompany soOffline[\s\S]*Accept friend request/);
});

test('what more can be asked of a player is only what applies, and nothing of a guest or by one', () => {
  const more = (change: Partial<SocialPlayer>, view: { leads?: boolean; account?: 'named' | 'guest' } = {}) =>
    socialMore(socialView({ ...home, account: 'named', ...view, friends: [{ ...online, ...change }] }), '1');
  assert.deepEqual(more({ friend: false }), ['block']);
  assert.deepEqual(more({}), ['unfriend', 'block']);
  assert.deepEqual(more({ friend: false, blocked: true }), ['unblock']);
  assert.deepEqual(more({ friend: false, inviting: true }), ['decline', 'block']);
  assert.deepEqual(more({ friend: false, company: true }), ['block']);
  assert.deepEqual(more({ friend: false, company: true }, { leads: true }), ['lead', 'remove', 'block']);
  assert.deepEqual([more({ guest: true }), more({}, { account: 'guest' })], [[], []]);
  assert.deepEqual(socialMore(socialView({ ...home, account: 'named' }), home.selfId), []);
});

test('one who waits for an answer can be answered though they are offline', () => {
  const waiting = { ...offline, id: '@Cal', friend: false, asking: true, inviting: true };
  const roster = socialView({ ...home, account: 'named', friends: [waiting] });
  const { request, invite, join } = socialOptions(roster, '@Cal', true);
  assert.deepEqual([request, invite, join], ['', '', 'Offline']);
  assert.ok(Object.values(socialOptions(roster, '@Cal', false)).every(Boolean));
  const card = playerDetails(roster, '@Cal', true, null, '');
  assert.match(card, /data-social-action="request" type="button">[\s\S]*Accept friend request/);
  assert.match(card, /data-social-action="accept" type="button">[\s\S]*Join their Company/);
  assert.match(card, /Decline invitation[\s\S]*Decline friend request[\s\S]*>Block</);
  const guest = socialView({ ...home, account: 'named', game: [...home.game, { ...online, guest: true }] });
  assert.equal(socialOptions(guest, '1', true).request, 'No account yet');
});

test('Sol Court exposes real open notices, volunteers and safe service details only in the city', () => {
  const service = {
    name: 'Rey',
    faction: 'Jovian Syndicate',
    missions: 12,
    wins: 9,
    rescues: 6,
    kills: 38,
    kit: { weapon: '<Horizon>', rarity: 'Rare', utility: 'Medical cartridge', throwable: 'Frag' },
  };
  const member = { id: '@Rey', name: '<Kite>', online: true, service };
  const court = soloRoster('Mercer', 'space', 'Sol Court');
  const view = socialView({
    ...court,
    game: [...court.game, member],
    account: 'named',
    postedBy: 'Mercer',
    departures: {
      notices: [{ name: 'Rey', mode: 2, difficulty: 2, seats: 2, interested: false }],
      volunteers: [],
      canPost: true,
      hardest: 1,
    },
  });
  const html = groupList(view, 'union');
  assert.match(html, /Expedition · Hard · 2 open/);
  assert.match(html, /Interested/);
  assert.doesNotMatch(html, /<Kite>/);
  const own = socialView({
    ...view,
    postedBy: 'Rey',
    departures: {
      ...view.departures!,
      notices: [{ name: 'Rey', mode: 2, difficulty: 1, seats: 3, interested: false }],
    },
  });
  assert.match(groupList(own, 'union'), /Close notice/);
  const actions = playerDetails(view, '@Rey', true, null, '');
  assert.match(actions, /data-profile.*Inspect/s);
  assert.doesNotMatch(actions, /12 missions/);
  const card = playerDetails(view, '@Rey', true, null, '', false, true);
  assert.match(card, /12 missions · 9 wins/);
  assert.match(card, /Rare &lt;Horizon&gt;/);
  assert.doesNotMatch(card, /<Horizon>/);
  assert.doesNotMatch(groupList(socialView({ ...view, place: 'mission' }), 'union'), /Interested/);
});

test('Company controls distinguish incoming invitations from leadership and seating restrictions', () => {
  const options = (leads: boolean, inviting = false) =>
    socialOptions(
      socialView({
        ...home,
        place: 'space',
        account: 'named',
        leads,
        departures: { notices: [], volunteers: [], canPost: false, hardest: 1 },
        friends: [{ ...online, id: 'mate', company: true }],
        game: [{ ...online, inviting, invited: inviting }],
      }),
      '1',
      true,
    );
  assert.equal(options(false).invite, 'Leader only');
  assert.equal(options(true).invite, 'Company full');
  assert.equal(options(false, true).invite, '');
  const blocked = socialView({ ...home, friends: [{ ...online, blocked: true }] });
  assert.equal(socialOptions(blocked, '1', true).join, 'Blocked');
});

test('an empty Group Finder reads the same aboard a vessel as in the Court', () => {
  const departures = { notices: [], volunteers: [], canPost: true, hardest: 1 };
  for (const place of ['space', 'orbit'] as const) {
    const view = socialView({ ...soloRoster('Mercer', place, 'Iron Vow'), departures });
    assert.match(departureBoard(view, newNotice()), /<p>No open departures here\.<\/p>/);
  }
});

test('Service data is only displayed for the matching account currently in this Court', () => {
  const service = { name: 'Rey', faction: 'Jovian Syndicate', missions: 3, wins: 2, kills: 8, rescues: 1 };
  const member = { ...online, id: '@Rey', service };
  const city = { ...home, place: 'space', account: 'named', game: [member] } as const;
  for (const entry of [
    { ...city, place: 'mission' as const },
    { ...city, friends: [{ ...member, blocked: true }] },
    { ...city, game: [], friends: [member] },
    { ...city, account: 'guest' as const },
    { ...city, game: [{ ...member, service: { ...service, name: 'Other' } }] },
  ])
    assert.doesNotMatch(playerDetails(socialView(entry), member.id, true, null, '', false, true), /3 missions/);
});

test('Notice controls wrap at the current unlock, send once, and recover from a lost connection', async () => {
  const draft = newNotice();
  const sent: string[] = [];
  const press = (control: string, id = '') =>
    handleNotice(
      draft,
      control,
      id,
      (action, name) => {
        sent.push(action + ' ' + name);
        return action === 'invite' ? Promise.reject(new Error('offline')) : Promise.resolve(null);
      },
      () => undefined,
      1,
    );
  await press('mode');
  await press('difficulty');
  assert.deepEqual([draft.mode, draft.difficulty], [1, 0]);
  await Promise.all([press('post'), press('post')]);
  await press('interest', '#guest');
  await press('interest', '@Ada');
  await press('retract', '@Ada');
  await press('invite', '@Ben');
  assert.equal(draft.pending, false);
  assert.match(draft.status, /Connection lost/);
  await press('close');
  assert.deepEqual(sent, ['post @1/0', 'interest @Ada', 'retract @Ada', 'invite @Ben', 'post @close']);
});
