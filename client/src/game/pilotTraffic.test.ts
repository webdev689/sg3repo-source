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
import { READ_MS } from '../net/socialLink.ts';
import { fieldLook } from '../../../shared/crew/portrait.ts';
import { lens } from '../gpu/raumPath.ts';
import { validLivery } from '../platform/liveries.ts';
import { courtRoster } from './courtRoster.ts';
import { withTies } from './friendsDesk.ts';
import { assignedPilots, PilotBerths, pilotTraffic } from './pilotTraffic.ts';
import { pilotWalk, separation } from './pilotWalk.ts';

// Use the same no-paint canvas as the human Company and orbit tests.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
} as unknown as typeof OffscreenCanvas;
const { PilotCourt } = await import('./pilotCourt.ts');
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

test('a pilot spends time on the bench and walks the same route back, without stepping across the corner', () => {
  const seat = { x: 4, z: 6, yaw: 0, sit: true };
  const route = pilotWalk(pilot(0), [{ x: 0, z: 0 }, { x: 0, z: 6 }, seat], seat)!;
  let seated = false;
  let prior = route(0);
  for (let i = 1; i <= 900; i++) {
    const next = route(i / 20);
    assert.ok(Math.abs(next.x) < 1e-6 || Math.abs(next.z - 6) < 1e-6);
    assert.ok(separation(next, prior) <= 0.12);
    if (next.gesture === 'sit') {
      seated = true;
      assert.equal(next.walking, false);
      assert.equal(separation(next, seat), 0);
    }
    prior = next;
  }
  assert.ok(seated);
  const replay = pilotWalk(pilot(0), [{ x: 0, z: 0 }, { x: 0, z: 6 }, seat], seat)!;
  assert.deepEqual(route(851.86), replay(851.86));
});

test('a real city wall diverts AI without changing player guidance, and visitors yield the last human place', () => {
  const blocks = [{ x: 0, z: 13, c: 1, s: 0, w: 5, d: 1 }];
  const guide = cityGuide({ blocks, people: [] });
  const player = { x: 0, z: 20, yaw: 0 };
  const initial = guide.follow(player, 4);
  const visitors = new PilotCourt();
  const traffic = present([pilot(0)]);
  let detour = false;
  for (let i = 0; i < 600; i++) {
    traffic.seconds = i / 20;
    const [peer] = visitors.frame(traffic, guide, [], [], player);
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

test('a commander recalled halfway home departs from the same footstep on both sides of a corner', () => {
  const end = { x: 9, z: 4, yaw: 0 };
  const walk = pilotWalk(pilot(0), [{ x: 0, z: 0 }, { x: 0, z: 4 }, end], end)!;
  const lengths = new Set<number>();
  for (let i = 0; i < 800; i++) {
    const time = i / 20;
    const pose = walk(time);
    if (!pose.walking) continue;
    const leave = walk.leave(pose, time);
    const first = leave(time)!;
    assert.ok(separation(pose, first) < 1e-6);
    const later = leave(time + 0.75)!;
    assert.ok(later.along <= first.along && later.distance >= first.distance);
    if (pose.along < walk(time - 0.02).along) lengths.add(Number(pose.x > 0));
  }
  assert.equal(lengths.size, 2);
});

test('all visitors can queue for one counter and start at distinct landing marks', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const player = { x: 5, z: 19, yaw: 0 };
  const crew = Array.from({ length: COURT_PLACES - 1 }, (_entry, i) => ({ ...pilot(i, 'Recruiting'), seed: 1 }));
  const traffic = present(crew);
  const steps = () => court.frame(traffic, guide, [], [], player);
  for (let i = 0; i < crew.length; i++) steps();
  const landed = steps();
  assert.equal(landed.length, crew.length);
  for (const [index, pilot] of landed.entries()) {
    for (const other of landed.slice(index + 1)) assert.ok(separation(pilot, other) > 0.8);
  }
  const atCounter = new Map<string, { x: number; z: number }>();
  for (let i = 0; i < 240 && atCounter.size !== crew.length; i++) {
    traffic.seconds = i / 2;
    for (const peer of steps()) if (!peer.walking && peer.along > 0) atCounter.set(peer.id, peer);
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
  assert.deepEqual(peers[0]?.look, fieldLook(0, 'Dorset'));
  assert.deepEqual(courtUse(player, peers, [], camera, 16 / 9), {
    kind: 'inspect',
    id: 'ai:p0',
    name: 'Inspect [AI] Harrow 0',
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
  traffic.seconds += 1.5;
  const [leaving] = court.frame(traffic, guide, [], [seated], player);
  assert.ok(leaving?.walking && leaving.id === seated.id && separation(leaving, seated) > 1);
});

test('arrivals enter from the pads and outgoing pilots retrace their route and relinquish Inspect', () => {
  const guide = cityGuide({ blocks: [], people: [] });
  const court = new PilotCourt();
  const player = { x: 0, z: 9, yaw: 0 };
  const camera = lens([0, 1.65, 9], 0, 0, 0, Math.PI / 2);
  const [presently] = court.frame(present([pilot(0)], 8), guide, [], [], player);
  const [enter, leave] = court.frame(present([pilot(1)], 8.1), guide, [], [], player);
  assert.ok(presently && enter && leave);
  assert.equal(enter.id, 'ai:p1');
  assert.deepEqual(assignedPilots([enter, leave]), ['p1']);
  assert.ok(separation(enter, { x: 0, z: 20 }) <= 2.75);
  assert.ok(separation(leave, presently) < 1e-6);
  assert.notEqual(courtUse(player, [leave], [], camera, 16 / 9)?.kind, 'inspect');
  const [fresh, going] = court.frame(present([pilot(1)], 11), guide, [], [], player);
  assert.ok(fresh && going && going.z > leave.z && fresh.walking);
  const arrived = court.frame(present([pilot(1)], 19), guide, [], [], player);
  assert.deepEqual(
    arrived.map((peer) => peer.id),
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
  const visitors = new PilotDeck();
  for (const task of ['At the chart', 'Standing by', 'Checking equipment', 'At the pads']) {
    const traffic = present(Array.from({ length: 4 }, (_unused, i) => pilot(i, task)));
    for (let i = 0; i < 1500; i++) {
      traffic.seconds = i / 20;
      const people = visitors.occupants(traffic, [], 0);
      assert.equal(people.length, 3);
      for (const { x, z } of people) {
        if (z < -6.6) {
          const radius = Math.hypot(x, z + 11.8);
          assert.ok(radius >= 1.91 && radius <= 5.48);
        } else if (z < -4.7) assert.ok(Math.abs(x) < 1.27);
      }
    }
    assert.equal(visitors.occupants(traffic, [], 2).length, 1);
    assert.equal(visitors.occupants(traffic, [], 3).length, 0);
  }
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
    assert.equal(orbit.names([0, 1.6, 0])[0]?.name, '[AI] Harrow 0');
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
