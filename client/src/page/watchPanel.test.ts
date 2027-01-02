import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { pilotName } from '../platform/pilotGlyph.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Contact, Watch } from '../../../shared/commanders.ts';
import { socialView, soloRoster } from '../platform/social.ts';
import { groupHeading, groupList, playerDetails } from './socialPanel.ts';
import { watchOrder, watchRequests } from './watchPanel.ts';

const pilot: Contact = {
  id: 'p15',
  seed: 2318045,
  name: 'Lowell',
  level: 16,
  pledge: 'Dorset',
  vessel: 'Iron Dawn',
  role: 'Medic',
  trait: 'Careful',
  union: 'Salt Company',
  task: 'Taking on supplies',
  planet: 'Raum',
  online: true,
  sorties: 134,
  wins: 83,
  modules: 3,
  kit: 2,
  wing: 'Grey 14',
  listing: 'Defense · Normal',
  bond: 'request',
  assigned: false,
  invited: true,
  shared: 3,
  line: 'Meet <me> there.',
  muted: false,
  auxiliary: false,
};

function service(change: Partial<Contact> = {}, prefs: Partial<Watch> = {}) {
  const row = { ...pilot, ...change };
  const watch: Watch = {
    now: 1,
    planet: 'Raum',
    court: [row],
    orbit: [],
    party: [],
    contacts: [row],
    fill: true,
    invites: true,
    radio: true,
    leader: true,
    union: '',
    note: '',
    ...prefs,
  };
  return socialView({
    ...soloRoster('Kes', 'space', 'Sol Court'),
    account: 'named',
    departures: { notices: [], volunteers: [], canPost: true, hardest: 1 },
    watch,
  });
}

test('a commander who is a friend is counted with the friends', () => {
  const data = service();
  assert.match(groupHeading(data, 'friends'), /0 \/ 0 online/);
  const [row, ...others] = data.watch!.contacts;
  const met = {
    ...data,
    watch: { ...data.watch!, contacts: [{ ...row!, bond: 'friend' as const, online: true }, ...others] },
  };
  assert.match(groupHeading(met, 'friends'), /1 \/ 1 online/);
  assert.match(groupHeading(met, 'game'), /1 player/);
});

test('contact actions keep invitations, privacy and safety without scripted call shortcuts', () => {
  const data = service({ bond: 'friend', listing: '', invited: false });
  const card = playerDetails(data, 'ai:p15', true, null, '');
  for (const verb of ['hail', 'plan', 'recall']) assert.equal(watchOrder(data, 'ai:p15', verb), undefined);
  assert.doesNotMatch(card, /Check in|Ask about orders|Recall a mission|chat, try/);
  for (const verb of ['mute', 'block', 'invite', 'remove']) {
    assert.ok(card.includes('data-watch="' + verb + '"'));
    assert.equal(watchOrder(data, 'ai:p15', verb), verb + ':p15');
  }
});

test('AI inspection and offers never claim human counts, memberships or action buttons', () => {
  const data = service();
  assert.match(groupHeading(data, 'game'), /1 player/);
  assert.match(groupList(data, 'game'), /data-player="ai:p15".*Lowell.*aria-label="O(?:n|ff)line"/s);
  assert.match(groupList(data, 'union'), /Post for 10 minutes.*Lowell.*Defense · Normal/s);
  assert.equal(watchRequests(data), 1);
  const card = playerDetails(data, 'ai:p15', true, null, '');
  assert.match(card, /data-profile.*Inspect/s);
  assert.doesNotMatch(card, /134 sorties/);
  const profile = playerDetails(data, 'ai:p15', true, null, '', false, true);
  assert.match(profile, /134 sorties · 83 wins · 3 together/);
  assert.doesNotMatch(profile, /data-social-action|data-watch=/);
  assert.doesNotMatch(card, /Meet &lt;me&gt; there/);
  assert.match(card, /Accept deployment.*Accept friend request.*Join Salt Company/s);
  assert.doesNotMatch(card, /data-social-action|<me>/);
  assert.equal(data.friends.length, 0);
  assert.equal(watchOrder(data, '@p15', 'friend'), undefined);
  assert.equal(watchOrder(data, 'ai:p15', 'friend'), 'friend:p15');
  assert.equal(watchOrder(data, 'ai:p15', 'invite'), 'invite:p15');
  assert.equal(watchOrder(data, 'ai:p15', 'lead'), undefined);
  assert.equal(watchOrder(data, '', 'radio'), 'radio:');
  assert.match(groupList(data, 'friends'), /data-watch="radio".*Radio · On/);
  assert.match(groupList(service({}, { radio: false }), 'friends'), /data-watch="radio".*Radio · Off/);
  assert.equal(watchOrder(data, '', 'fill'), 'fill:');
});

test('a lone player with an assigned pilot can explicitly request a room for late arrivals', () => {
  assert.equal(watchOrder(service(), '', 'host'), undefined);
  const ready = service({}, { party: [pilot] });
  assert.equal(watchOrder(ready, '', 'host'), 'host:');
  assert.match(groupList(ready, 'friends'), /Host reinforcements/);
  const hosting = service({}, { hosted: true, party: [pilot] });
  assert.equal(watchOrder(hosting, '', 'host'), undefined);
  assert.equal(watchOrder(hosting, '', 'standdown'), 'standdown:');
  assert.match(groupList(hosting, 'friends'), /Stop hosting/);
});

test('the local roster follows actual capacity and departures without hiding contacts', () => {
  const data = service({ bond: 'friend' });
  const away = socialView({ ...data, localPilots: [] });
  assert.doesNotMatch(groupList(away, 'game'), /Lowell/);
  assert.match(groupList(away, 'friends'), /Lowell/);
  const back = socialView({ ...data, localPilots: ['p15'] });
  assert.match(groupList(back, 'game'), /Lowell/);
});

test('the profile has no channel coaching or radio log on deck, in the field, or in Sol Court', () => {
  const data = service({ bond: 'friend' });
  const watch = { ...data.watch!, court: [], orbit: [pilot], party: [pilot] };
  const ready = { ...watch, orbit: [] };
  const relieved = { ...data, place: 'mission' as const, watch: { ...ready, deployed: [] } };
  for (const current of [data, { ...data, place: 'orbit' as const, watch }, { ...data, watch: ready }, relieved]) {
    const card = playerDetails(current, 'ai:p15', true, null, '');
    assert.doesNotMatch(card, /chat, try|bring a medic|what are your goals|Meet &lt;me&gt;|Radio/);
    assert.ok(card.includes(pilotName('Lowell')));
  }
  const guest = playerDetails({ ...data, account: 'guest' }, 'ai:p15', true, null, '');
  assert.doesNotMatch(guest, /together|<b>Radio|data-watch|chat, try/);
  assert.doesNotMatch(groupList(relieved, 'game'), /Lowell/);
  assert.match(groupList({ ...relieved, watch: { ...ready, party: [], deployed: [pilot] } }, 'game'), /Lowell/);
});

test('blocks, guests and changes of leader revoke stale commands, while auxiliaries stay in their AI Union', () => {
  const data = service({ bond: 'blocked' });
  assert.equal(watchRequests(data), 0);
  assert.doesNotMatch(groupList(data, 'game'), /Lowell/);
  assert.match(groupList(data, 'friends'), /Blocked/);
  assert.equal(watchOrder(data, 'ai:p15', 'unblock'), 'unblock:p15');
  assert.equal(watchOrder(data, 'ai:p15', 'hail'), undefined);
  assert.equal(watchOrder({ ...service(), account: 'guest' }, 'ai:p15', 'hail'), undefined);
  const other = service({ muted: true, bond: 'friend', auxiliary: true }, { leader: false, union: 'Salt Company' });
  assert.match(groupList(other, 'union'), /<b>Salt Company<\/b>.*Auxiliary/s);
  assert.equal(watchOrder(other, '', 'leave'), 'leave:');
  assert.equal(watchOrder(other, '', 'fill'), undefined);
  assert.equal(watchOrder(other, 'ai:p15', 'invite'), undefined);
  assert.equal(watchOrder(other, 'ai:p15', 'auxiliary'), 'auxiliary:p15');
  assert.equal(watchRequests(other), 0);
});

test('a full human Court suppresses local AI without removing the relationship', () => {
  const data = service({ bond: 'friend' });
  data.game = Array.from({ length: 16 }, (_unused, i) => ({ id: '@' + i, name: 'Human ' + i, online: true }));
  assert.doesNotMatch(groupList(data, 'game'), /Lowell/);
  assert.match(groupList(data, 'friends'), /Lowell/);
});

test('active flights hide unavailable actions and retain recent squadmates in Friends', () => {
  const away = service({ bond: 'none', invited: false, available: false });
  assert.equal(watchOrder(away, 'ai:p15', 'invite'), undefined);
  assert.match(groupList(away, 'friends'), /Lowell/);
  const active = service(
    { bond: 'none', shared: 0, task: 'In the field', invited: false },
    { deployed: [pilot], hosted: true },
  );
  assert.equal(watchOrder(active, 'ai:p15', 'invite'), undefined);
  assert.equal(watchOrder(active, '', 'standdown'), undefined);
  assert.match(groupList(active, 'friends'), /In the field/);
  assert.equal(watchOrder(active, 'ai:p15', 'block'), 'block:p15');
});

test('the name glyph follows the verified contact across the roster, listings, Company and inspection', () => {
  const data = service({}, { party: [pilot] });
  const tagged = pilotName('Lowell');
  const shown = [
    groupList(data, 'game'),
    groupList(data, 'friends'),
    groupList(data, 'union'),
    playerDetails(data, data.selfId, true, null, ''),
    playerDetails(data, 'ai:p15', true, null, ''),
  ];
  const hidden = /Medic|Careful|Taking on supplies|Grey 14|Meet &lt;me&gt;|<b>Radio<|Wings recruiting|Commanders ·/;
  for (const sight of shown) {
    assert.ok(sight.includes(tagged));
    assert.doesNotMatch(sight, hidden);
  }
  const details = playerDetails(data, 'ai:p15', true, null, '', false, true);
  assert.match(details, /Iron Dawn.*Level 16.*Raum.*Salt Company.*134 sorties/s);
  assert.doesNotMatch(details, hidden);
  assert.equal(details.match(/class="soRecord"/g)?.length, 1);
  const display = { alias: 'Lowell', foundry: 'Dorset', vessel: pilot.vessel, livery: 2, modules: 1 } as const;
  const inspected = playerDetails(data, 'ai:p15', true, null, '', false, true, display);
  assert.equal(inspected.split(tagged).length - 1, 2, 'both the header and the portrait caption show the glyph');
  data.game.push({ id: '@p15', name: 'Lowell', online: true });
  assert.ok(!playerDetails(data, '@p15', true, null, '').includes(tagged));
  const escaped = playerDetails(service({ name: '<Beacon>' }), 'ai:p15', true, null, '');
  assert.ok(escaped.includes(pilotName('&lt;Beacon&gt;')));
  assert.doesNotMatch(escaped, /<Beacon>/);
});

test('a commander who agreed a run stays a contact before the first mission together', () => {
  const met = { bond: 'none', shared: 0, invited: false } as const;
  assert.doesNotMatch(groupList(service(met), 'friends'), /Lowell/);
  assert.match(groupList(service({ ...met, agreed: true }), 'friends'), /Lowell/);
});

test('a listing is answered, an invitation is taken up, and whoever then leads is told from the rest', () => {
  const offers = service({ invited: false, bond: 'none' });
  assert.doesNotMatch(groupList(offers, 'union'), /No open departures/);
  for (const unavailable of [service({ bond: 'blocked' }), service({ online: false }), service({ assigned: true })])
    assert.match(groupList(unavailable, 'union'), /No open departures/);
  assert.equal(watchOrder(offers, 'ai:p15', 'answer'), 'answer:p15');
  assert.equal(watchOrder(offers, 'ai:p15', 'invite'), undefined);
  assert.match(playerDetails(offers, 'ai:p15', true, null, ''), /data-watch="answer"[^>]*><b>Answer listing/);
  const idle = service({ invited: false, bond: 'none', listing: '' });
  assert.equal(watchOrder(idle, 'ai:p15', 'answer'), undefined);
  assert.equal(watchOrder(idle, 'ai:p15', 'invite'), 'invite:p15');
  const taken = { invited: false, bond: 'none', listing: '', assigned: true } as const,
    lead = { by: 'p15', at: 'kestrel/high-kite', kind: 'open', level: 1, made: 5, ready: true } as const;
  assert.match(groupList(service(taken, { party: [pilot] }), 'friends'), /Company member/);
  assert.match(groupList(service(taken, { party: [pilot], lead }), 'friends'), /Company leader/);
  assert.match(
    playerDetails(service(taken, { party: [pilot] }), 'ai:p15', true, null, '', false, true),
    /Assigned to your squad/,
  );
  assert.match(
    playerDetails(service(taken, { party: [pilot], lead }), 'ai:p15', true, null, '', false, true),
    /Leads your squad/,
  );
});

test('only joined pilots enable own-card departure, which waits for deployed crews', () => {
  assert.doesNotMatch(groupList(service(), 'game'), /button[^>]*data-self/);
  const data = service({}, { party: [pilot] });
  assert.match(groupList(data, 'game'), /button[^>]*data-self/);
  const card = playerDetails(data, data.selfId, true, null, '');
  assert.match(card, /Lowell.*Auto-fill will switch off.*Leave Company/s);
  assert.doesNotMatch(card, /data-watch|data-profile/);
  const flying = service({}, { party: [pilot], deployed: [pilot] });
  assert.doesNotMatch(playerDetails(flying, flying.selfId, true, null, ''), /Leave Company/);
});

test('roster, listing, party and inspection use the ID-bound Union nameplate even with duplicate callsigns', () => {
  const other = { ...pilot, id: 'p19' };
  const roster = service({}, { party: [pilot], court: [pilot, other], contacts: [pilot, other] });
  const profile = (tag: string): CommanderDisplay => ({
    alias: pilot.name,
    foundry: pilot.pledge,
    vessel: pilot.vessel,
    livery: 0,
    modules: 0,
    union: {
      name: 'Salt Company',
      tag,
      rank: 'Member',
      sigil: { base: 0, mark: 1, tint: 2 },
      outfit: false,
      insignia: false,
    },
  });
  const data: typeof roster = { ...roster, pilotDisplays: { p15: profile('SALT'), p19: profile('TIDE') } };
  for (const key of ['game', 'friends', 'union'] as const) {
    const shown = groupList(data, key);
    for (const tag of ['SALT', 'TIDE']) assert.ok(shown.includes(pilotName('Lowell [' + tag + ']')));
  }
  for (const id of ['ai:p15', data.selfId]) {
    const shown = playerDetails(data, id, true, null, '');
    assert.ok(shown.includes(pilotName('Lowell [SALT]')));
    assert.doesNotMatch(shown, /TIDE/);
  }
  const shown = playerDetails(data, 'ai:p19', true, null, '', false, true);
  assert.ok(shown.includes(pilotName('Lowell [TIDE]')));
  assert.doesNotMatch(shown, /\[SALT\]/);
});
