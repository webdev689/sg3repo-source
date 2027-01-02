import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settled } from 'node:timers/promises';
import type { Pilot, Watch } from '../../../shared/commanders.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { COURT_PLACES, ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import type { Profile } from '../mission/run.ts';
import type { Ties } from '../net/socialLink.ts';
import type { Heard } from '../net/channels.ts';
import { people, welcome } from '../net/roomForTests.ts';
import { READ_MS, SocialLink, tiesOf } from '../net/socialLink.ts';
import type { Paused } from '../platform/messages.ts';
import { socialView, type SocialSnapshot } from '../platform/social.ts';
import { options } from '../../../shared/crew/look.ts';
import { commanderLook, fieldLook } from '../../../shared/crew/portrait.ts';
import { lens } from '../gpu/raumPath.ts';
import { validLivery } from '../platform/liveries.ts';
import { courtRoster } from './courtRoster.ts';
import { FriendsDesk, withTies } from './friendsDesk.ts';
import { assignedPilots, PilotBerths, pilotDisplays, pilotTraffic, visiting } from './pilotTraffic.ts';
import { pilotWalk, separation, toward, type Position } from './pilotWalk.ts';

// Use the same no-paint canvas as the human Company and orbit tests.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { musters, PilotCourt, stopsOf } = await import('./pilotCourt.ts');
const { PilotDeck } = await import('./pilotDeck.ts');
const { DeckCompany } = await import('./deckCompany.ts');
const { Keel } = await import('../mission/keel/keel.ts');
const { OrbitShips } = await import('./orbitShips.ts');
const { courtUse } = await import('./courtUse.ts');
const { cityGuide, clear } = await import('./courtGuide.ts');

function pilot(index: number, task = 'Checking Sol Relay'): Pilot {
  return {
    id: 'p' + index,
    name: 'Harrow ' + index,
    vessel: 'Dust ' + index,
    seed: index * 5399,
    level: index + 1,
    pledge: 'Dorset',
    role: 'Medic',
    trait: 'Loyal',
    task,
    planet: 'Raum',
    online: true,
    union: 'Fourth',
    sorties: 25,
    wins: 17,
    modules: 26,
    kit: 1,
    wing: '',
    listing: '',
  };
}

function present(crew: Pilot[], seconds = 0) {
  const watch: Watch = {
    now: seconds * 1000,
    planet: 'Raum',
    court: crew,
    orbit: crew,
    party: crew,
    contacts: [],
    fill: true,
    invites: true,
    radio: true,
    union: '',
    leader: false,
    note: '',
  };
  return { watch, seconds };
}

test('first sample uses the accounts clock, minor poll jitter does not move feet, stale assignments lapse', () => {
  const clock = new HandClock();
  let watch: Watch | undefined = present([pilot(0)], 100).watch;
  const sample = pilotTraffic(() => watch, clock);
  assert.equal(sample()?.seconds, 100);
  clock.advance(30_000);
  watch = present([pilot(0)], 130.12).watch;
  assert.equal(sample()?.seconds, 130);
  clock.advance(101_000);
  assert.equal(sample(), undefined);
  watch = undefined;
  assert.equal(sample(), undefined);
  watch = present([pilot(1)], 241).watch;
  assert.equal(sample()?.watch.court[0]?.id, 'p1');
});

test('a pilot wears what they chose for themselves, not their faction’s uniform', () => {
  const looks = Array.from({ length: 500 }, (_unused, index) => commanderLook(index * 5399));
  assert.ok(new Set(looks.map((look) => JSON.stringify(look))).size > 450);
  for (const field of ['face', 'skin', 'hair', 'beard', 'color'] as const)
    assert.equal(new Set(looks.map((look) => look[field])).size, options[field].length, field);
  // The Militia fatigues are a recruit's issue, and nobody buys a faction's own attire.
  assert.deepEqual([...new Set(looks.map((look) => look.outfit))].sort(), [0, 1, 2, 5, 6, 7, 8]);
  assert.ok(looks.every((look) => look.headset === 0 && !look.officer));
});

test('a pilot walks to the bench once, without stepping across the corner, and stays there', () => {
  const seat = { x: 4, z: 6, yaw: 0, sit: true };
  const corner = [{ x: 0, z: 0 }, { x: 0, z: 6 }, seat];
  const route = pilotWalk(pilot(0), corner, seat, 0)!;
  let prior = route(0);
  let arrived = false;
  for (let i = 1; i <= 2400; i++) {
    const next = route(i / 20);
    assert.ok(Math.abs(next.x) < 1e-6 || Math.abs(next.z - 6) < 1e-6);
    assert.ok(separation(next, prior) <= 0.12);
    assert.ok(next.distance >= prior.distance);
    if (arrived) assert.ok(!next.walking && separation(next, seat) === 0);
    arrived ||= separation(next, seat) === 0;
    prior = next;
  }
  assert.equal(prior.gesture, 'sit');
  assert.deepEqual(route(51.86), pilotWalk(pilot(0), corner, seat, 0)!(51.86));
});

const ARRIVALS = { x: 0, z: 20 };
/** Each of `crew` comes in at Arrivals, one a frame, to a court where nobody was. */
function landed(
  court: InstanceType<typeof PilotCourt>,
  traffic: ReturnType<typeof present>,
  player: Position,
  guide = cityGuide({ blocks: [], people: [] }),
) {
  const steps = () => court.frame(traffic, guide, [], [], { yaw: 0, ...player });
  const { court: crew } = traffic.watch;
  traffic.watch = { ...traffic.watch, court: [] };
  steps();
  traffic.watch = { ...traffic.watch, court: crew };
  for (let i = 1; i < crew.length; i++) steps();
  return steps;
}

test('a real city wall diverts AI without changing player guidance, and visitors yield the last human place', () => {
  const blocks = [{ x: 0, z: 13, c: 1, s: 0, w: 5, d: 1 }];
  const guide = cityGuide({ blocks, people: [] });
  const player = { x: 0, z: 20, yaw: 0 };
  const initial = guide.follow(player, 4);
  const visitors = new PilotCourt();
  const traffic = present([pilot(0)]);
  const steps = landed(visitors, traffic, player, guide);
  let detour = false;
  for (let i = 0; i < 600; i++) {
    traffic.seconds = i / 20;
    const [peer] = steps();
    assert.ok(peer);
    assert.ok(clear(blocks, peer.x, peer.z));
    if (peer.z > 12.8 && peer.z < 13.2 && Math.abs(peer.x) > 2.8) detour = true;
  }
  assert.ok(detour);
  assert.deepEqual(guide.follow(player, 4), initial);
  const full = Array.from({ length: COURT_PLACES - 1 }, () => player);
  assert.equal(visitors.frame(traffic, guide, [], full, player).length, 0);
  assert.equal(visitors.frame(undefined, guide, [], [], player).length, 0);
});

test('a commander called away halfway sets off from the same footstep, turning on the spot first', () => {
  const end = { x: 9, z: 4, yaw: 0 };
  const walk = pilotWalk(pilot(0), [{ x: 0, z: 0 }, { x: 0, z: 4 }, end], end, 0)!;
  for (const time of [1.2, 2.4, 3.6, 5]) {
    const pose = walk(time);
    assert.ok(pose.walking);
    const back = { x: 0, z: -20, yaw: 0 };
    const away = pilotWalk(pilot(0), [pose, back], back, time, pose)!;
    const first = away(time);
    assert.ok(separation(pose, first) < 1e-6 && Math.abs(first.yaw - pose.yaw) < 1e-6);
    assert.equal(first.distance, pose.distance);
    assert.ok(away(time + 2).walking && away(time + 2).distance > pose.distance);
  }
});

test('a pilot goes from each stop straight on to the next, and never back to Arrivals until they leave', () => {
  for (const task of ['Visiting the market', 'Checking Sol Relay', 'On leave', 'Meeting the squad']) {
    const traffic = present([pilot(3, task)]);
    const steps = landed(new PilotCourt(), traffic, { x: 0, z: 30 });
    const stood: Position[] = [];
    let away = false;
    for (let i = 0; i < 6000; i++) {
      traffic.seconds = i / 10;
      const [peer] = steps();
      assert.ok(peer && !peer.sprint);
      away ||= separation(peer, ARRIVALS) > 5;
      if (away) assert.ok(separation(peer, ARRIVALS) > 3, task + ' at ' + traffic.seconds);
      if (!peer.walking && away && !stood.some((spot) => separation(spot, peer) < 0.5)) stood.push(peer);
    }
    assert.ok(stood.length >= Math.min(3, stopsOf(pilot(3, task)).length), task + ' ' + stood.length);
  }
});

test('squads meet in different parts of the city, and the members of one stand together', () => {
  const meeting = (index: number, wing: string) => stopsOf({ ...pilot(index, 'Meeting the squad'), wing })[0]!;
  const wings = Array.from({ length: 30 }, (_unused, i) => 'Rook ' + (i + 1));
  const places = new Set(wings.map((wing) => musters.findIndex((place) => separation(place, meeting(1, wing)) < 1.31)));
  assert.ok(places.size > 4 && !places.has(-1));
  assert.ok(separation(meeting(1, 'Rook 1'), meeting(2, 'Rook 1')) < 2.61);
});

test('one bound for their ship walks to Arrivals once and is gone', () => {
  const traffic = present([pilot(0)]);
  const steps = landed(new PilotCourt(), traffic, { x: 0, z: 30 });
  for (traffic.seconds = 0; traffic.seconds < 40; traffic.seconds += 0.1) assert.equal(steps().length, 1);
  traffic.watch = { ...traffic.watch, court: [pilot(0, 'Returning to ship')] };
  let here = true;
  for (; traffic.seconds < 240; traffic.seconds += 0.1) {
    const [peer] = steps();
    assert.ok(here || !peer, 'nobody comes back');
    here = !!peer;
  }
  assert.ok(!here);
});

test('all visitors can queue for one counter and start at distinct landing marks', () => {
  const court = new PilotCourt();
  const player = { x: 5, z: 19, yaw: 0 };
  const crew = Array.from({ length: COURT_PLACES - 1 }, (_entry, i) => ({ ...pilot(i, 'Recruiting'), seed: 1 }));
  const traffic = present(crew);
  const steps = landed(court, traffic, player);
  const first = steps();
  assert.equal(first.length, crew.length);
  for (const [index, pilot] of first.entries()) {
    assert.ok(separation(pilot, ARRIVALS) <= 3.2);
    for (const other of first.slice(index + 1)) assert.ok(separation(pilot, other) > 0.8);
  }
  const atCounter = new Map<string, { x: number; z: number }>();
  for (let i = 0; i < 240 && atCounter.size !== crew.length; i++) {
    traffic.seconds = i / 2;
    for (const peer of steps()) if (!peer.walking && separation(peer, ARRIVALS) > 5) atCounter.set(peer.id, peer);
  }
  assert.equal(atCounter.size, crew.length);
  for (const [id, pose] of atCounter) {
    for (const [other, point] of atCounter) if (other !== id) assert.ok(separation(pose, point) >= 0.9);
  }
});

test('Inspect opens an AI record, never a username, and one nearby visitor answers a greeting', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const visitors = new PilotCourt();
  const traffic = present([pilot(0)], 8);
  const player = { x: 0, z: 9, yaw: 0 };
  const camera = lens([0, 1.65, 9], 0, 0, 0, Math.PI / 2);
  const peers = visitors.frame(traffic, guide, [], [], player, 'wave');
  assert.equal(peers[0]?.account, null);
  assert.equal(peers[0]?.ai, true);
  assert.deepEqual(peers[0]?.look, commanderLook(0));
  assert.deepEqual(courtUse(player, peers, [], camera, 16 / 9), {
    kind: 'inspect',
    id: 'ai:p0',
    ai: true,
    name: 'Inspect Harrow 0',
  });
  const replaced = { ...peers[0], account: 'Harrow' };
  assert.deepEqual(courtUse(player, [replaced], [], camera, 16 / 9), {
    kind: 'inspect',
    id: '@Harrow',
    name: 'Inspect Harrow 0',
  });
  traffic.seconds += 1;
  assert.equal(visitors.frame(traffic, guide, [], [], player)[0]?.gesture, 'wave');
});

test('a guest can see a public visitor and a newly arrived human takes that place before the next draw', () => {
  const peer = { id: '7', name: 'Ada', x: 0, z: 0, level: 10, account: 'Ada' };
  const room = { selfId: '1', roster: () => [peer], localPilots: ['p0'] };
  const { watch } = present([pilot(0)]);
  const guest = { watch, username: null } as unknown as Ties;
  const social = () => withTies(courtRoster('Kes', room), guest, false);
  assert.equal(social().account, 'guest');
  assert.deepEqual(social().localPilots, ['p0']);
  assert.equal(social().game.length, 2);
  room.roster = () =>
    Array.from({ length: COURT_PLACES - 1 }, (_each, index) => ({
      ...peer,
      id: String(index + 2),
      account: String(index + 2),
    }));
  assert.deepEqual(social().localPilots, []);
  assert.equal(social().game.length, COURT_PLACES);
  room.selfId = '';
  assert.deepEqual(social().localPilots, []);
});

test('a visitor stands and walks away when a player takes their bench, staying on the local roster', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const player = { x: 0, z: 20, yaw: 0 };
  const traffic = present([pilot(0, 'On leave')]);
  let seated;
  for (let i = 0; i < 90; i++) {
    traffic.seconds = i / 2;
    const [pose] = court.frame(traffic, guide, [], [], player);
    if (pose?.gesture === 'sit') {
      seated = pose;
      break;
    }
  }
  assert.ok(seated);
  const [standing] = court.frame(traffic, guide, [], [seated], player);
  assert.ok(standing && standing.id === seated.id && !standing.gesture);
  assert.ok(separation(standing, seated) < 1e-6);
  traffic.seconds += 2.5;
  const [leaving] = court.frame(traffic, guide, [], [seated], player);
  assert.ok(leaving?.walking && leaving.id === seated.id && separation(leaving, seated) > 1);
  for (; traffic.seconds < 300; traffic.seconds += 0.5) {
    const [peer] = court.frame(traffic, guide, [], [seated], player);
    assert.ok(peer && (peer.walking || separation(peer, seated) > 0.84), 'nobody sits on a player');
  }
});

test('arrivals enter from the pads, outgoing pilots walk off from where they stand and relinquish Inspect', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const player = { x: 0, z: 9, yaw: 0 };
  const camera = lens([0, 1.65, 9], 0, 0, 0, Math.PI / 2);
  const frame = (seconds: number) => court.frame(present([pilot(1)], seconds), guide, [], [], player);
  const [presently] = court.frame(present([pilot(0)], 8), guide, [], [], player);
  const [enter, leave] = frame(8.1);
  assert.ok(presently && enter && leave);
  assert.equal(enter.id, 'ai:p1');
  assert.deepEqual(assignedPilots([enter, leave]), ['p1']);
  assert.ok(separation(presently, ARRIVALS) > 5, 'one already here is at their task');
  assert.ok(separation(enter, ARRIVALS) <= 2.75);
  assert.ok(separation(leave, presently) < 1e-6);
  assert.notEqual(courtUse(player, [leave], [], camera, 16 / 9)?.kind, 'inspect');
  const [fresh, going] = frame(12);
  assert.ok(fresh && going && separation(going, ARRIVALS) < separation(leave, ARRIVALS) && fresh.walking);
  assert.deepEqual(
    frame(30).map((peer) => peer.id),
    ['ai:p1'],
  );
});

test('a block ends every projection including any pending departure without waiting for another task', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const deck = new PilotDeck();
  const sky = new PilotBerths();
  const player = { x: 0, z: 9, yaw: 0 };
  const orbit = { place: 3, ships: [] };
  const visible = present([pilot(0)], 8);
  const blocked = { ...pilot(0), bond: 'blocked' } as Watch['contacts'][number];
  const after = { ...visible, watch: { ...visible.watch, contacts: [blocked] } };
  for (const sample of [visible, after]) {
    const count = sample === visible ? 1 : 0;
    assert.equal(court.frame(sample, guide, [], [], player).length, count);
    assert.equal(deck.occupants(sample, [], 0).length, count);
    assert.equal(sky.around(orbit, sample).length, count);
  }
});

test('deck movements clear the chart and narrow pressure jambs, Company places always take priority', () => {
  const tasks = ['At the chart', 'Standing by', 'Checking equipment', 'At the pads'];
  const visitors = new PilotDeck();
  const crew = (task: string) => Array.from({ length: 4 }, (_unused, i) => pilot(i, task));
  // Every task after every other, and the first of them from the door.
  const order = tasks.flatMap((task) => tasks.flatMap((next) => (next === task ? [] : [task, next])));
  const traffic = present(crew(order[0]!));
  visitors.occupants({ ...traffic, watch: { ...traffic.watch, party: [] } }, [], 0);
  let prior = new Map<string, Position>();
  for (const [turn, task] of order.entries()) {
    traffic.watch = { ...traffic.watch, party: crew(task) };
    const walked = new Map<string, number>();
    for (let i = 1; i <= 700; i++) {
      traffic.seconds = turn * 35 + i / 20;
      const people = visitors.occupants(traffic, [], 0);
      assert.equal(people.length, 3);
      for (const { id, x, z } of people) {
        if (z < -6.6) {
          const radius = Math.hypot(x, z + 11.8);
          assert.ok(radius >= 1.91 && radius <= 5.48, `${id} to ${task}: ${x},${z}`);
        } else if (z < -4.7) assert.ok(Math.abs(x) < 1.27);
        const step = separation(prior.get(id) ?? { x, z }, { x, z });
        assert.ok(step < 0.15, `${id} jumps to ${task}`);
        walked.set(id, (walked.get(id) ?? 0) + step);
      }
      prior = new Map(people.map((each) => [each.id, each]));
    }
    for (const metres of walked.values()) assert.ok(metres < 25, 'one walk, not one after another');
    for (const { walking } of visitors.occupants(traffic, [], 0)) assert.ok(!walking);
  }
  assert.equal(visitors.occupants(traffic, [], 2).length, 1);
  assert.equal(visitors.occupants(traffic, [], 3).length, 0);
});

test('a solo commander can host a pilot on deck without a Company socket or leadership transfer', () => {
  const watch = present([pilot(2, 'Checking equipment')]);
  const social = { ties: null as Ties | null, read: () => assert.fail('no membership change') };
  const clock = new HandClock();
  const deck = new DeckCompany(
    () => assert.fail('no human room'),
    clock,
    social,
    () => watch,
  );
  const profile = { look: fieldLook(1, 'Dorset'), title: 0 };
  deck.frame({ x: 0, z: -6.15, yaw: 0 }, profile, false);
  assert.equal(deck.onWatch()[0]?.id, 'ai:p2');
  const mine = { ...profile, alias: 'Kes', planet: 'Raum' } as unknown as Profile;
  const roster = deck.roster(mine, [], ['p3'])!;
  assert.equal(roster.location, 'Raum');
  assert.deepEqual(roster.localPilots, ['p2', 'p3']);
  assert.equal(deck.gathered, false);
  assert.equal(deck.aboardOf, '');
  deck.frame(null, profile, false);
  assert.equal(deck.onWatch().length, 0);
});

test('late boarders see only the pilots actually aboard until the Company comes home', () => {
  const crew = [pilot(0, 'At the chart'), pilot(1, 'Standing by')];
  const { watch, seconds } = present(crew);
  const deck = new PilotDeck();
  const stationed = { ...watch, court: [], orbit: [] };
  const away = { ...stationed, deployed: [crew[1]!] };
  assert.deepEqual(assignedPilots(deck.occupants({ watch: away, seconds }, [], 1)), ['p0']);
  assert.deepEqual(assignedPilots(deck.occupants({ watch: stationed, seconds }, [], 1)), ['p0', 'p1']);
  assert.deepEqual(deck.occupants(undefined, [], 0), []);
});

test('the first frame after a real boarding gives Social, the doors and the deck the same free seats', async () => {
  let room: Heard | undefined;
  const clock = new HandClock();
  const social = {
    ties: { username: 'Ada', company: { leader: 'Ada', members: [] } } as unknown as Ties,
    read: () => undefined,
  };
  const traffic = present([pilot(0), pilot(1), pilot(2)]);
  const deck = new DeckCompany(
    (heard) => {
      room = heard;
      return Promise.resolve({ send: () => undefined, close: () => undefined });
    },
    clock,
    social,
    () => traffic,
  );
  const mine = { alias: 'Ada', look: fieldLook(1, 'Dorset'), title: 0 } as unknown as Profile;
  const frame = () => deck.frame({ x: 0, z: -6.15, yaw: 0 }, mine, false);
  frame();
  await settled();
  room!.message(welcome(3));
  assert.deepEqual(deck.roster(mine)?.localPilots, ['p0', 'p1', 'p2']);
  room!.message(people(1, [{ player: 7, name: 'Harrow', account: 'Ben', x: 1 }]));
  frame();
  const aboard = deck.roster(mine)!;
  assert.deepEqual(aboard.localPilots, ['p0', 'p1']);
  assert.deepEqual(
    aboard.game.map(({ name }) => name),
    ['Ada', 'Harrow'],
  );
  assert.deepEqual(assignedPilots(deck.onWatch()), aboard.localPilots);
  room!.message(people(2, []));
  frame();
  assert.deepEqual(deck.roster(mine)?.localPilots, ['p0', 'p1', 'p2']);
});

test('different players sharing an orbit locate every pilot at the same berth', () => {
  const traffic = present(Array.from({ length: 36 }, (_item, index) => pilot(index)));
  const human = (place: number) => ({ place, livery: 0, modules: 0, pledge: null, name: 'Blue', crew: [] });
  const pairs = (place: number, other: number) =>
    new PilotBerths()
      .around({ place, ships: [human(other)] }, traffic, 'raum')
      .flatMap((ship) => (ship.pilot ? [[ship.place, ship.pilot]] : []));
  const seats = pairs(0, 11);
  assert.equal(seats.length, 36);
  assert.deepEqual(pairs(11, 0), seats);
});

test('all 500 candidates still leave the player and every occupied berth alone, even with a stale planet', () => {
  const traffic = present(Array.from({ length: 500 }, (_unused, i) => pilot(i)));
  const berths = new PilotBerths();
  const orbit = { place: 24, ships: [] };
  const ships = berths.around(orbit, traffic, 'raum');
  assert.equal(ships.length, ORBIT_PLACES - 1);
  const places = new Set(ships.map((ship) => ship.place));
  assert.equal(places.size, ships.length);
  assert.ok(!places.has(24));
  assert.ok(ships.every((ship) => validLivery(ship.livery) && ship.modules === 26));
  const human = {
    place: ships[0]!.place,
    livery: 0,
    modules: 0,
    pledge: null,
    name: 'Human',
    crew: [{ name: 'Ada', account: 'Ada', level: 8 }],
  };
  const full = { place: 24, ships: [human] };
  const reserved = berths.around(full, traffic, 'Raum');
  assert.equal(reserved.length, ORBIT_PLACES - 1);
  assert.deepEqual(
    reserved.filter(({ place }) => place === human.place),
    [human],
  );
  assert.deepEqual(berths.around(full, traffic, 'Elsewhere'), [human]);
  assert.deepEqual(berths.around(null, traffic), []);
});

test('bridge draws an AI hull and identity, then yields its place immediately to a real arrival', async () => {
  const clock = new HandClock();
  const traffic = present([pilot(0)]);
  const body: Record<string, unknown> = { place: 0, ships: [] };
  let reads = 0;
  const orbit = new OrbitShips(
    { orbit: () => Promise.resolve(body) },
    () => 0,
    clock,
    () => false,
    () => traffic,
    () => {
      reads++;
    },
  );
  const original = Keel.around.bind(Keel);
  let sky: readonly Neighbour[] = [];
  Keel.around = (ships) => {
    sky = ships;
    return new Set(ships.map(({ id }) => id));
  };
  try {
    orbit.frame('', false);
    await settled();
    orbit.frame('', false);
    assert.equal(sky[0]?.vessel, 'Dust 0');
    assert.equal(orbit.names([0, 1.6, 0])[0]?.name, 'Harrow 0');
    assert.equal(orbit.names([0, 1.6, 0])[0]?.ai, true);
    assert.deepEqual(orbit.crews(), []);
    assert.deepEqual(orbit.pilots(), ['p0']);
    assert.equal(reads, 1);
    body.ships = [
      {
        place: 1,
        name: 'Blue',
        livery: 1,
        modules: 0,
        pledge: null,
        crew: [{ account: 'Ada', name: 'Ada', level: 1 }],
      },
    ];
    clock.advance(READ_MS);
    orbit.frame('', false);
    await settled();
    orbit.frame('', false);
    assert.ok(sky.some((ship) => ship.vessel === 'Blue'));
    assert.equal(orbit.names([0, 1.6, 0]).find(({ name }) => name === 'Ada')?.ai, undefined);
    assert.deepEqual(
      orbit.crews().map(({ name }) => name),
      ['Ada'],
    );
    assert.equal(reads, 1, 'a routine badge update needs no duplicate read');
    orbit.frame('', false, false, null, { planet: 'Kestrel' });
    assert.deepEqual(orbit.pilots(), [], 'a warp never carries old AI across when fleet reports are missing');
    assert.deepEqual(
      sky.map((ship) => ship.vessel),
      ['Blue'],
    );
    orbit.frame('', false, true);
    assert.deepEqual(orbit.pilots(), []);
    orbit.frame('', false);
    await settled();
    orbit.frame('', false);
    assert.equal(reads, 2, 'registration on a new planet refreshes even at the same berth');
  } finally {
    Keel.around = original;
  }
});

test('offline and disconnected play never fabricate a live orbit or AI attendance', async () => {
  const clock = new HandClock();
  let reads = 0;
  const traffic = present([pilot(0)]);
  const original = Keel.around.bind(Keel);
  Keel.around = () => new Set();
  try {
    for (const accounts of [null, { orbit: () => Promise.reject(new Error('offline')) }]) {
      const orbit = new OrbitShips(
        accounts,
        () => 0,
        clock,
        () => false,
        () => traffic,
        () => {
          reads++;
        },
      );
      orbit.frame('', false);
      await settled();
      orbit.frame('', false);
      assert.deepEqual(orbit.pilots(), []);
      assert.deepEqual(orbit.crews(), []);
      assert.equal(orbit.chartShips.size, 0);
    }
    assert.equal(reads, 0);
  } finally {
    Keel.around = original;
  }
});

test('Union passenger changes suppress duplicate public visits before the next Social watch', async (context) => {
  const { unionLink } = await import('../net/unionLink.ts');
  const { absentPilots } = await import('./pilotTraffic.ts');
  const traffic = present([pilot(0), pilot(1)]);
  const ashore = { ...traffic, watch: { ...traffic.watch, party: [] } };
  const berths = new PilotBerths();
  const orbit = { place: 24, ships: [] };
  assert.equal(berths.around(orbit, ashore, 'raum').length, 2);
  const boarding = context.mock.method(unionLink, 'current', () => ({
    formations: [{ aboard: [{ id: 'p1', ai: true }] }],
  }));
  assert.ok(absentPilots(ashore.watch).has('p1'));
  assert.deepEqual(
    berths.around(orbit, ashore, 'raum').map((ship) => ship.pilot),
    ['p0'],
  );
  boarding.mock.restore();
  assert.equal(berths.around(orbit, ashore, 'raum').length, 2);
});

test('a commander who boards a Union frigate leaves Sol Court on foot by Arrivals', async (context) => {
  const { unionLink } = await import('../net/unionLink.ts');
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const player = { x: 0, z: 9, yaw: 0 };
  const frame = (seconds: number) => {
    const { watch } = present([pilot(0)], seconds);
    return court.frame({ watch: { ...watch, party: [] }, seconds }, guide, [], [], player);
  };
  const [before] = frame(8);
  context.mock.method(unionLink, 'current', () => ({ formations: [{ aboard: [{ id: 'p0', ai: true }] }] }));
  const [leaving] = frame(8.1);
  assert.ok(before && leaving, 'nobody vanishes from the square');
  assert.ok(separation(leaving, before) < 0.1);
  const [nearer] = frame(12);
  assert.ok(nearer && separation(nearer, ARRIVALS) < separation(leaving, ARRIVALS));
  assert.equal(frame(60).length, 0);
});

function contacts() {
  const first = pilot(15);
  const other = pilot(16);
  const second = { ...other, name: first.name, outfit: commanderLook(other.seed).outfit === 8 ? 1 : 8 };
  const traffic = present([first, second]);
  traffic.watch.contacts = [first, second, pilot(17), pilot(18)].map((person) => ({
    ...person,
    bond: person.id === 'p17' ? 'blocked' : 'friend',
    assigned: true,
    invited: false,
    shared: 1,
    line: 'Private',
    muted: false,
    auxiliary: false,
  }));
  return traffic;
}

test('Social inspection preserves each pilot’s live look, modules and paint despite a shared callsign', () => {
  const traffic = contacts();
  const { watch } = traffic;
  const ships = new PilotBerths().around({ place: 0, ships: [] }, traffic);
  const displays = pilotDisplays(watch);
  assert.equal(pilotDisplays(watch), displays);
  assert.deepEqual(Object.keys(displays), ['p15', 'p16', 'p18']);
  for (const person of watch.orbit) {
    const ship = ships.find((row) => row.pilot === person.id)!;
    assert.deepEqual(displays[person.id], {
      alias: person.name,
      look: visiting(person).look,
      foundry: ship.pledge,
      vessel: ship.name,
      livery: ship.livery,
      modules: ship.modules,
    });
  }
  for (const username of ['Kes', null]) {
    const view = socialView(withTies(courtRoster('Kes'), tiesOf({ username, watch }), false));
    assert.equal(view.pilotDisplays, displays);
    assert.equal(view.game.length, 1);
  }
});

test('an open card follows Union gear and rank changes by pilot ID between Social polls', async (context) => {
  const { unionLink } = await import('../net/unionLink.ts');
  const { watch } = contacts();
  const social = () => Promise.resolve({ username: 'Kes', watch });
  const sent: SocialSnapshot[] = [];
  const friends = new FriendsDesk(new SocialLink({ social }, new HandClock()), {
    menus: (said) => {
      if (said.kind === 'roster') sent.push(said.social);
    },
    canVisit: () => false,
    visit: () => assert.fail('unexpected visit'),
  });
  friends.opens({ kind: 'paused', alias: 'Kes', context: 'vessel' } as Paused);
  await settled();
  const frame = () => {
    friends.frame('open', null);
    return sent.at(-1)!.pilotDisplays!;
  };
  const before = frame();
  assert.equal(before.p15?.union, undefined);
  const house = { name: 'North Watch', tag: 'NTHW', sigil: { base: 1, mark: 2, tint: 3 } };
  const member = { ai: true, id: 'p15', tag: house.tag, rank: 'Officer', equipped: ['outfit'] };
  let registry = {
    people: [member, { ...member, id: 'p16', tag: '' }, { ...member, id: 'p18', ai: false }],
    directory: [house],
  };
  const read = context.mock.method(unionLink, 'current', () => registry);
  const shown = frame();
  assert.deepEqual(shown.p15?.union, { ...house, rank: 'Officer', outfit: true, insignia: false });
  assert.equal(shown.p16?.union, null);
  assert.equal(shown.p18?.union, undefined);
  assert.equal(frame(), shown);
  registry = structuredClone(registry);
  assert.equal(frame(), shown, 'unrelated polls leave the card alone');
  assert.equal(sent.length, 2);
  registry = { ...registry, people: [{ ...member, rank: 'Leader', equipped: ['insignia'] }] };
  assert.deepEqual(frame().p15?.union, { ...house, rank: 'Leader', outfit: false, insignia: true });
  registry = { ...registry, directory: [] };
  assert.equal(frame().p15?.union, undefined);
  read.mock.restore();
  assert.equal(frame().p15?.union, undefined);
  assert.equal(sent.length, 4);
});

test('the same Court and deck visitor wears the earned badge and coat without changing faces', () => {
  const person = pilot(27);
  const look = commanderLook(person.seed);
  const uniform = { ...person, title: 12, outfit: look.outfit === 8 ? 1 : 8, glyph: 5 };
  const worn = visiting(uniform);
  assert.deepEqual(worn.look, { ...look, outfit: uniform.outfit });
  assert.equal(worn.title, 'Pathfinder');
  assert.equal(worn.glyph, 5);
  const walk = pilotWalk(
    uniform,
    [
      { x: 0, z: 0 },
      { x: 1, z: 1 },
    ],
    { x: 1, z: 1, yaw: 0 },
    0,
  )!;
  assert.equal(walk(4).title, 'Pathfinder');
  assert.equal(walk(4).ai, true);
  assert.equal(walk(4).look.outfit, uniform.outfit);
  assert.equal(visiting(person).title, undefined);
});

test('a pair with an agreed meeting place stand on opposite sides looking at each other', () => {
  for (const i of musters.keys()) {
    const one = stopsOf({ ...pilot(3, 'Meeting the squad'), courtStop: i * 2 })[0]!;
    const other = stopsOf({ ...pilot(9, 'Meeting the squad'), courtStop: i * 2 + 1 })[0]!;
    assert.ok(Math.abs(separation(one, other) - 2.6) < 0.01);
    assert.ok(Math.cos(one.yaw - toward(one, other)) > 0.999);
    assert.ok(Math.cos(other.yaw - toward(other, one)) > 0.999);
  }
});
