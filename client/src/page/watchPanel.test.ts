import { encodePlan } from '../../../shared/commandPlan.ts';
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
  memory: 'Held the hill.',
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

test('AI inspection and offers never claim human counts, memberships or action buttons', () => {
  const data = service();
  assert.match(groupHeading(data, 'game'), /1 player/);
  assert.match(groupList(data, 'game'), /data-player="ai:p15".*Lowell.*>AI</);
  assert.match(groupList(data, 'union'), /Post for 10 minutes.*AI departures.*Defense · Normal/s);
  assert.equal(watchRequests(data), 1);
  const card = playerDetails(data, 'ai:p15', true, null, '');
  assert.match(card, /134 sorties · 83 wins · 3 together/);
  assert.match(card, /Meet &lt;me&gt; there/);
  assert.match(card, /Accept deployment.*Accept friend request.*Join Salt Company/s);
  assert.doesNotMatch(card, /data-social-action|<me>/);
  assert.equal(data.friends.length, 0);
  assert.equal(watchOrder(data, '@p15', 'friend'), undefined);
  assert.equal(watchOrder(data, 'ai:p15', 'friend'), 'friend:p15');
  assert.equal(watchOrder(data, 'ai:p15', 'invite'), 'invite:p15');
  assert.equal(watchOrder(data, 'ai:p15', 'lead'), undefined);
  assert.equal(watchOrder(data, '', 'radio'), 'radio:');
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

test('chat suggestions follow the actual channel, transfers and the current account', () => {
  const data = service({ bond: 'friend' });
  const card = (change: Partial<typeof data>) => playerDetails({ ...data, ...change }, 'ai:p15', true, null, '');
  assert.match(card({}), /In Sol Court chat/);
  assert.doesNotMatch(card({ localPilots: [] }), /chat, try/);
  assert.doesNotMatch(card({ place: 'orbit' }), /chat, try/);
  assert.doesNotMatch(card({ account: 'guest' }), /together|Held the hill|AI radio|data-watch|chat, try/);
  const watch = { ...data.watch!, court: [], orbit: [pilot] };
  assert.match(card({ place: 'orbit', watch }), /In Orbit chat/);
  const ready = { ...watch, orbit: [], party: [pilot] };
  assert.match(card({ place: 'mission', watch: ready }), /In Company chat/);
  assert.match(card({ watch: ready, leads: false }), /bring a medic/);
  assert.doesNotMatch(card({ watch: ready, leads: true }), /bring a medic/);
  const relieved = { ...data, place: 'mission' as const, watch: { ...ready, deployed: [] } };
  assert.doesNotMatch(card(relieved), /chat, try/);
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
  assert.match(groupList(other, 'union'), /Salt Company · AI Union.*Auxiliary/s);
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

test('the service card shows real branch data, shared memories and plans only to the owner', () => {
  const data = service({
    mind: {
      field: {
        drill: { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' },
        style: 'Flank',
        resolve: 70,
        caution: 10,
        focus: 67,
        rescue: 56,
        reason: 'I watch the left.',
      },
      campaign: { mentor: 'Pike', standing: 'Trainee', history: ['I trained with Pike.'] },
      mood: 'Weary',
      goal: 'Regroup',
      nerve: 42,
      warmth: 50,
      loyalty: 78,
      reputation: 52,
      friend: 'Pike',
      rival: 'Voss',
      memory: 'Voss and I finally cleared the air.',
    },
    approach: { style: 'Guard', resolve: 58, caution: 42, focus: 50, rescue: 40 },
    connection: {
      lesson: 'Wick helped my soldier.',
      trust: 65,
      respect: 57,
      resentment: 0,
      episodes: ['Held the hill.', 'Helped <the crew>.'],
      promise: { difficulty: 'Brutal', condition: 'supplies', state: 'agreed' },
    },
  });
  const panel = (connected: boolean) => playerDetails(data, 'ai:p15', connected, null, '');
  assert.match(panel(true), /Field tactics.*Flank.*With you · Guard.*Campaign.*Trainee.*Mentor · Pike/s);
  assert.match(panel(true), /Wick helped/);
  assert.match(panel(true), /Field drill · nearest rescues, others cover, suppress first if pinned/);
  assert.doesNotMatch(panel(false), /Wick helped|With you · Guard/);
  assert.match(panel(true), /Weary · Regroup.*Wingmate · Pike.*Rival · Voss/s);
  assert.match(panel(true), /Trust 65 · Respect 57 · Resentment 0/);
  assert.match(panel(true), /Brutal with extra supplies/);
  assert.match(panel(true), /Helped &lt;the crew&gt;/);
  assert.match(panel(true), /Recall another run/);
  assert.equal(panel(true).split('Held the hill.').length, 2);
  assert.doesNotMatch(panel(false), /Between you|Brutal|Held the hill|Meet &lt;me&gt;/);
  const row = data.watch!.contacts[0]!;
  row.assigned = true;
  assert.match(panel(true), /What have you learned/);
  row.muted = true;
  assert.doesNotMatch(panel(true), /What have you learned/);
  assert.doesNotMatch(panel(true), /cleared the air|Recall another run|Meet &lt;me&gt;/);
  row.bond = 'blocked';
  assert.doesNotMatch(panel(true), /Weary|Between you|Held the hill/);
});

test('the inspection card identifies the actual order and the alternate triggers', () => {
  const data = service({
    mind: {
      field: {
        plan: encodePlan(2, 2, 2, 3),
        backup: encodePlan(8, 8, 1, 5),
        reserve: encodePlan(32, 32, 4, 2),
        style: 'Guard',
        resolve: 60,
        caution: 35,
        rescue: 50,
        focus: 50,
        reason: 'Waiting.',
      },
      mood: 'Ready',
      goal: 'Train the crew',
      nerve: 50,
      warmth: 50,
      loyalty: 50,
      reputation: 50,
    },
  });
  const screen = playerDetails(data, 'ai:p15', true, null, '');
  assert.match(screen, /Field discovery · split up → give cover, then regroup/);
  assert.match(screen, /Alternative · extracting → hold position, then push forward/);
  assert.match(screen, /Alternative · hurt badly → flank, then give cover/);
});

test('a listing is answered, an invitation is taken up, and whoever then leads is told from the rest', () => {
  const offers = service({ invited: false, bond: 'none' });
  assert.equal(watchOrder(offers, 'ai:p15', 'answer'), 'answer:p15');
  assert.equal(watchOrder(offers, 'ai:p15', 'invite'), undefined);
  assert.match(playerDetails(offers, 'ai:p15', true, null, ''), /data-watch="answer"[^>]*><b>Answer listing/);
  const idle = service({ invited: false, bond: 'none', listing: '' });
  assert.equal(watchOrder(idle, 'ai:p15', 'answer'), undefined);
  assert.equal(watchOrder(idle, 'ai:p15', 'invite'), 'invite:p15');
  const taken = { invited: false, bond: 'none', listing: '', assigned: true } as const,
    lead = { by: 'p15', at: 'kestrel/high-kite', kind: 'open', level: 1, made: 5, ready: true } as const;
  assert.match(groupList(service(taken, { party: [pilot] }), 'friends'), /Assigned · Medic/);
  assert.match(groupList(service(taken, { party: [pilot], lead }), 'friends'), /Leading · Medic/);
  assert.match(playerDetails(service(taken, { party: [pilot] }), 'ai:p15', true, null, ''), /Assigned to your squad/);
  assert.match(playerDetails(service(taken, { party: [pilot], lead }), 'ai:p15', true, null, ''), /Leads your squad/);
});
