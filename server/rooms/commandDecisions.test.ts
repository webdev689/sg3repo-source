import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Tactics } from '../../shared/commanders.ts';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { SILENT } from '../../shared/rooms/rally.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { lease, reserve } from '../accounts/commandDuty.ts';
import { pilot, startWatch } from '../accounts/commandPopulation.ts';
import { relief } from '../accounts/commandWatch.ts';
import { pay } from '../accounts/earnings.ts';
import { HOUR, MINUTE } from '../accounts/limits.ts';
import { keepSave } from '../accounts/saves.ts';
import { FILES, HOLD, pads, WAR } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';
import { reliefOf } from './missionRelief.ts';
import { equipmentOf } from './missionSeats.ts';
import { arrivedOf, goersOf } from './missionWords.ts';

// Identical Jovian pilot and track record in two independent accounts databases. Only
// the events on that soldier's pad and the witness's assistance differ.
const commander = 'p55';
const hidden = /Private|s1a2|private-receipt|other-1|Cold Harbor|Wick|trust|respect|resentment|episodes|veterans/;
type Assigned = Awaited<ReturnType<typeof relief>>;

async function launch(team: Assigned) {
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const room = pads({}, {}, undefined, orders, team);
  const lead = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.2);
  const start = lead.rally!.start!;
  const visitor = start.soldiers[1]!;
  assert.equal(visitor.relief?.id, commander);
  assert.doesNotMatch(JSON.stringify(start), hidden);
  const manifest = JSON.parse(start.manifest) as { soldiers: ({ tactics?: Tactics } | null)[] };
  const ordersAtLaunch = manifest.soldiers[1]!.tactics;
  assert.ok(ordersAtLaunch);
  assert.deepEqual(ordersAtLaunch, team[0]!.tactics);
  assert.deepEqual(visitor.relief?.tactics, ordersAtLaunch);
  assert.equal(manifest.soldiers[0]?.tactics, undefined);
  lead.lands();
  // They search what lies about before they take up the post their orders give them.
  const movement = Array.from({ length: 40 }, () => {
    room.pass(0.5, () => ({ x: 1 }));
    const state = lead.state();
    assert.ok(state.t > 0);
    assert.equal(state.squad.mates.length, 1);
    return { leader: [state.p.x, state.p.z], ally: state.squad.mates[0]!.p.x };
  });
  assert.equal(room.restarts.count, 0);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  assert.deepEqual(room.paid[0]!.relief, [commander]);
  assert.deepEqual(room.paid[0]!.reliefPads, [1]);
  delete manifest.soldiers[1]!.tactics;
  return { manifest, ordersAtLaunch, movement, seed: start.seed };
}

async function history(helped: boolean) {
  const {
    named,
    ask,
    clock,
    rows,
    deps: { database },
  } = accounts();
  const start = now + HOUR - MINUTE;
  clock.now = start;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = savedGame(0);
  assert.ok(await keepSave(database, id, save, JSON.stringify(FILES.ada), start, true));
  await reserve(database, id, commander, start, false, 3).run();
  const original = await relief(database, id, start);
  assert.equal(original[0]?.id, commander);
  const human = sent({ id: 's1a2-3', name: 'Private Name', call: 'Wick' }, { rescued: helped ? ['other-1'] : [] });
  const ally = sent({ id: 'other-1', name: 'Private Name', call: 'Private' }, { status: helped ? 'standing' : 'left' });
  for (const i of [1, 2, 2]) {
    const receipt = sortie('private-receipt' + i, [human, ally], {
      at: start + i,
      place: 'Cold Harbor, Tern',
      objective: 'Defense',
      level: 3,
    });
    assert.ok(
      await pay(
        database,
        id,
        save,
        JSON.stringify({
          alias: FILES.ada.alias,
          credits: 100,
          alloy: 0,
          shards: 0,
          relief: [commander],
          reliefPads: [1],
          sortie: receipt,
        }),
      ),
    );
  }
  assert.equal(await rows('command_sorties'), 2);
  const current = await relief(database, id, start + 3);
  assert.deepEqual(current[0]!.mind, original[0].mind);
  assert.notDeepEqual(current[0]!.tactics, original[0].tactics);
  const before = await launch(current);
  const next = await relief(database, id, now + HOUR);
  assert.equal(next[0]!.sorties, original[0].sorties + 2);
  assert.equal(next[0]!.wins, original[0].wins + 2);
  const field = next[0]!.mind!.field!;
  assert.match(field.landmark!, helped ? /needed help/ : /missed extraction/);
  assert.match(field.landmark!, /Cold Harbor/);
  assert.doesNotMatch(JSON.stringify(next), /Private|s1a2|private-receipt|other-1|Wick|resentment|episodes/);
  assert.deepEqual(await relief(database, id, now + HOUR + 1), next);
  const after = await launch(next);
  // The next leader gets the same pilot's experience without inheriting the private bond.
  clock.now = start + lease;
  assert.deepEqual(await relief(database, id, clock.now), []);
  const other = await named('Quill');
  const account = (await ask('GET', '/v1/me', { token: other })).body['account'] as { id: string };
  await reserve(database, account.id, commander, clock.now, false, 3).run();
  const fresh = await relief(database, account.id, clock.now);
  assert.deepEqual(fresh[0]!.mind, next[0]!.mind);
  assert.notDeepEqual(fresh[0]!.tactics, next[0]!.tactics);
  assert.deepEqual(await relief(database, id, clock.now), []);
  return { original, current, next, before, after };
}

test('a rescue or missed extraction changes the very next launch and the following watch at equal rank, kit and wins', async () => {
  const helped = await history(true);
  const missed = await history(false);
  assert.deepEqual(helped.original, missed.original);
  for (const key of ['before', 'after'] as const) {
    const a = helped[key].ordersAtLaunch;
    const b = missed[key].ordersAtLaunch;
    assert.equal(a.style, 'Support');
    assert.equal(b.style, 'Guard');
    assert.ok(a.caution < b.caution && a.resolve > b.resolve && a.rescue > b.rescue);
    assert.deepEqual(helped[key].manifest, missed[key].manifest);
    assert.equal(helped[key].seed, missed[key].seed);
    const left = helped[key].movement;
    const right = missed[key].movement;
    assert.deepEqual(
      left.map(({ leader }) => leader),
      right.map(({ leader }) => leader),
    );
    assert.ok(
      left.some(({ ally }, index) => Math.abs(ally - right[index]!.ally) > 0.1),
      JSON.stringify({ left, right }),
    );
  }
  assert.equal(helped.next[0]!.mind!.field!.style, 'Support');
  assert.equal(missed.next[0]!.mind!.field!.style, 'Guard');
  // Only the orders change between the initial briefing and the private debrief.
  const file = (crew: Assigned) =>
    JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), crew: null, relief: crew });
  const fresh = arrivedOf(file(helped.original), now);
  const seat = { ...fresh, account: 'ada', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const refresh = (crew: Assigned) =>
    equipmentOf(
      [seat],
      () => Promise.resolve(file(crew)),
      () => now,
    );
  assert.equal((await refresh(helped.current))(), true);
  assert.deepEqual(seat.relief, reliefOf(helped.current));
  assert.equal((await refresh(helped.current))(), false);
  assert.equal((await refresh([]))(), true);
  assert.deepEqual(seat.relief, []);
});

test('the room keeps legacy equipment and defaults when orders are absent or malformed, and strips extra fields', () => {
  const member = pilot(55, startWatch()[55]!, now);
  const legacy = reliefOf([member]);
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0]!.relief?.tactics, undefined);
  const valid = { style: 'Support', resolve: 0, caution: 100, rescue: 80, focus: 59 } satisfies Tactics;
  for (const invalid of [
    null,
    'Support',
    {},
    { ...valid, style: 'Invalid' },
    { ...valid, focus: NaN },
    { ...valid, caution: 101 },
    { ...valid, resolve: -1 },
    { ...valid, rescue: 0.5 },
    { ...valid, rescue: '80' },
  ]) {
    assert.deepEqual(reliefOf([{ ...member, tactics: invalid }]), legacy);
  }
  const clean = reliefOf([
    { ...member, tactics: { ...valid, episode: 'Private', owner: 'Private' }, connection: { trust: 100 } },
  ]);
  assert.deepEqual(clean[0]!.relief?.tactics, valid);
  assert.doesNotMatch(JSON.stringify(clean), hidden);
  const spoofed = JSON.stringify({ file: JSON.stringify({ ...FILES.ada, relief: [{ ...member, tactics: valid }] }) });
  assert.deepEqual(arrivedOf(spoofed, now).relief, []);
});
