import assert from 'node:assert/strict';
import { test } from 'node:test';
import { socialOptions, socialView, soloRoster, type SocialPlayer } from '../platform/social.ts';
import { noTitle } from '../platform/commanderCareer.ts';
import { titleList } from './commanderProgress.ts';
import { equippedRoster, groupList, groupHeading, playerDetails, socialPanel } from './socialPanel.ts';

const home = soloRoster('Mercer', 'mission', 'Raum Relay');
const online: SocialPlayer = { id: '1', name: 'Kite', glyph: 12, online: true, location: 'Sol Court', join: 'public' };
const offline: SocialPlayer = { ...online, id: '2', name: 'Corvus', online: false };

test('Game and Union follow the equipped Commander, even when clearing a stale host title', () => {
  const self = { id: home.selfId, name: 'Mercer', online: true, title: 'Lost in Orbit', glyph: 0 };
  const entry = { ...home, game: [self, online], union: [self, online] };
  const titles = titleList('Mercer', [0], () => ({ getItem: () => null, setItem: () => {} }));
  const banner = { earned: [7], selected: 7 };
  titles.select(0);
  const dressed = equippedRoster(entry, banner, titles);
  assert.match(groupList(dressed, 'game'), /Of the Last Fleet/);
  titles.select(noTitle);
  const cleared = equippedRoster(entry, banner, titles);
  assert.doesNotMatch(groupList(cleared, 'game'), /Lost in Orbit|Of the Last Fleet/);
  for (const group of ['game', 'union'] as const) {
    assert.match(groupList(cleared, group), /Wyrm banner/);
    assert.equal(cleared[group]?.[1]?.glyph, online.glyph);
  }
  assert.match(groupList(equippedRoster(entry), 'game'), /Lost in Orbit/);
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

test('Deferred Union is distinct from an empty service and supports offline members just like Friends', () => {
  assert.equal(socialPanel().match(/data-group=/gu)?.length, 3);
  assert.match(groupList(socialView(home), 'union'), /Coming soon/);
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
