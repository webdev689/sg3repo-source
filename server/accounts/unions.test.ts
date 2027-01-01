import { watch, watchAction } from './commandWatch.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sent, sortie, now } from '../../shared/crew/crewForTests.ts';
import { squadFirst } from '../../shared/crew/gearDesk.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { UnionView } from '../../shared/union/types.ts';
import { destinations } from '../../shared/union/catalog.ts';
import { accounts } from './accountsForTests.ts';
import { orbit } from './orbit.ts';
import { unionTags } from './unionTags.ts';
import { pay } from './earnings.ts';
import { deleteSave, keepSave } from './saves.ts';
import { stay } from './places.ts';
import { population, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { snapshot, DAY } from './unionStore.ts';
import type { Statement } from './database.ts';

const game = savedGame(0);
const sigil = { base: 0, mark: 2, tint: 3 };
const found = { type: 'found', name: 'Glass Harbor', tag: 'GLAS', sigil };
type ResponseBody = {
  view: UnionView;
  revision: number;
  refused: string | null;
  crew?: string;
  positions: Record<string, { x: number }>;
  starfarers: { serial: number; seed: number; name: string; faction: string; bionics: string[]; points: number }[];
};
function world() {
  const made = accounts();
  made.clock.now = now;
  const database = made.deps.database;
  async function visitor(alias: string, seed: number, slot = 0, session?: string) {
    const token = session ?? (await made.guest());
    const { id } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    await keepSave(
      database,
      id,
      savedGame(slot),
      JSON.stringify({
        alias,
        cleared: true,
        pledge: 'Jovian',
        soldierServicePoints: 30,
        intro: { seed, kills: 3, vessel: 'Bright Star' },
        haul: { bank: { credits: 15000 } },
      }),
      now,
      true,
    );
    const enter = () => stay(database, 0, [{ account: id, network: 'home', slot }], [id], made.clock.now);
    const ask = async (body: object = {}) => {
      const answer = await made.ask('POST', '/v1/union', { token, body: { slot, ...body } });
      assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 125));
      return answer.body as ResponseBody;
    };
    const order = async (action: object, revision?: number, nonce: string = crypto.randomUUID()) =>
      ask({ action, nonce, revision: revision ?? (await ask()).revision });
    const run = async (action: object) => {
      const said = await order(action);
      assert.equal(said.refused, null, said.refused ?? '');
      return said;
    };
    const crew = async () =>
      JSON.parse((await made.ask('POST', '/v1/crew', { token, body: { slot } })).body['crew'] as string) as Roster;
    return { token, id, enter, ask, order, run, crew, witness: { account: id, slot, alias, seed } };
  }
  return { made, database, visitor };
}
test('account, counter, command replay and concurrency share one wallet', async () => {
  const { visitor, database, made } = world();
  const a = await visitor('Mariner', 9);
  const initial = await a.ask();
  assert.equal(initial.view.people.length, 501);
  assert.ok(initial.view.directory.length > 0);
  assert.ok(initial.view.people.some((one) => one.ai && one.rank === 'Member' && one.tag));
  const roster = await a.crew();
  const [person] = squadFirst(roster).filter(({ loan }) => !loan);
  assert.ok(person);
  const { seed, name, faction, bionics, points } = person;
  const serial = roster.soldiers.find(({ id }) => id === person.id)!.serial;
  assert.deepEqual(initial.starfarers[0], { serial, seed, name, faction, bionics, points });
  assert.equal(JSON.stringify(initial).includes(a.id), false);
  assert.match((await a.order({ type: 'apply' })).refused!, /Unionmaster/);
  await a.enter();
  const approved = await a.order({ type: 'apply' }, initial.revision, 'test-order');
  assert.equal(approved.refused, null);
  assert.equal((await a.order({ type: 'apply' }, initial.revision, 'test-order')).refused, null);
  assert.ok((await a.order(found, approved.revision, 'test-order')).refused);
  assert.equal((await a.crew()).credits, 14500);
  await a.run(found);
  const before = await a.ask();
  const orders = await Promise.all(
    [3000, 4500].map((credits) => a.order({ type: 'pledge', credits }, before.revision)),
  );
  assert.equal(orders.filter((offer) => !offer.refused).length, 1);
  const after = await a.ask();
  assert.equal((await a.crew()).credits + after.view.union!.fund, 14500);
  assert.ok((await a.order({ type: 'award', writs: 1000 })).refused);
  assert.ok((await a.order({ type: 'dress', serial: 5555, headgear: 1, outfit: true })).refused);
  assert.equal((await a.ask()).view.me.writs, 0);
  assert.equal((await made.ask('POST', '/v1/union', { body: { slot: 0 } })).status, 401);
  await deleteSave(database, a.id, game);
  assert.equal(await made.rows('union_commands'), 0);
  assert.equal((await snapshot(database, now)).state.members[initial.view.me.id], undefined);
});
test('an idle page with the current register gets a short answer, and the whole of it once anything changes', async () => {
  const { visitor } = world();
  const [a, b] = [await visitor('Mariner', 9), await visitor('Tideway', 11)];
  await a.ask();
  await b.ask();
  const { revision } = await a.ask();
  const idle = await a.ask({ revision });
  assert.deepEqual(idle, { pulse: true, revision, positions: {} });
  // Without a register of one's own, or after anybody's change, the page is sent everything.
  const stranger = await visitor('Newcomer', 12);
  assert.ok((await stranger.ask({ revision })).view.me);
  assert.equal((await a.ask({ revision })).view.people.length, 503);
});
test('the first read after a mission settles its rewards, for a page at rest and for one on a deck', async () => {
  const { visitor, database, made } = world();
  const a = await visitor('Mariner', 9);
  await a.enter();
  await a.run({ type: 'apply' });
  await a.run(found);
  await a.run({ type: 'pledge', credits: 6000 });
  await a.run({ type: 'frigate' });
  const back = async (key: string, body: object) => {
    const { view, revision } = await a.ask();
    const run = { key, members: [view.me.id], planet: 'raum', won: true, hard: false };
    await database.prepare('INSERT INTO union_events(receipt,body) VALUES(?1,?2)').bind(key, JSON.stringify(run)).run();
    assert.ok((await a.ask({ revision, ...body })).view, key);
    assert.equal(await made.rows('union_events'), 0);
  };
  await back('first', {});
  await a.run({ type: 'board' });
  await back('second', { position: { x: 1, z: 2, yaw: 0 } });
});
test('two authenticated commanders, shared mission, personal Writs, ship, cabin, transfer and deletion', async () => {
  const { visitor, database, made } = world();
  const a = await visitor('Mariner', 9),
    b = await visitor('Pathfinder', 10);
  await a.enter();
  await a.run({ type: 'apply' });
  await a.run(found);
  const guest = (await b.ask()).view.me;
  await a.run({ type: 'invite', id: guest.id });
  await b.run({ type: 'accept', tag: 'GLAS' });
  assert.ok((await b.order({ type: 'transfer', id: guest.id })).refused);
  const witnesses = [a.witness, b.witness];
  const reports: string[] = [];
  for (const one of [a, b]) {
    const lead = (await one.crew()).soldiers[0]!;
    const report = JSON.stringify({
      ...one.witness,
      witnesses,
      began: now - 120000,
      until: now,
      front: 'raum/court',
      deeds: {
        kind: 'hold',
        level: 2,
        region: 'raum/court',
        won: true,
        home: true,
        kills: 0,
        rescues: 0,
        stands: 0,
        jobs: [],
      },
      credits: 0,
      alloy: 0,
      shards: 0,
      sortie: sortie('same-drop', [sent(lead)], { at: now, primary: true, credits: 0, level: 2 }),
    });
    if (one === a)
      for (const [index, id] of ['another-run', 'third-run'].entries()) {
        const until = now + (index + 1) * 30000;
        reports.push(
          JSON.stringify({
            ...(JSON.parse(report) as object),
            began: until - 30000,
            until,
            sortie: sortie(id, [sent(lead)], { at: until, credits: 0, level: 2 }),
          }),
        );
      }
    assert.ok(await pay(database, one.id, game, report));
    assert.ok(await pay(database, one.id, game, report));
    assert.equal((await one.ask()).view.me.writs, 17);
  }
  assert.equal(await made.rows('union_receipts'), 1);
  assert.equal((await b.ask()).view.union!.missions, 1);
  await a.run({ type: 'pledge', credits: 6000 });
  await a.run({ type: 'frigate' });
  await a.run({ type: 'board' });
  const boarding = await b.ask({
    action: { type: 'board' },
    revision: (await b.ask()).revision,
    nonce: 'board-case',
    position: { x: 4, z: -3, yaw: 2 },
  });
  assert.equal(boarding.refused, null);
  assert.deepEqual(boarding.positions[guest.id], { x: 0, z: 9.6, yaw: 0 });
  const cabin = await a.ask({ position: { x: 1, z: 2, yaw: 3 } });
  assert.equal(cabin.view.formations[0]!.aboard.length, 2);
  assert.equal((await b.ask()).positions[cabin.view.me.id]?.x, 1);
  const pulse = await a.ask({ revision: cabin.revision, position: { x: 3, z: 2, yaw: 1 } });
  assert.ok('pulse' in pulse && pulse.pulse === true);
  assert.equal('view' in pulse, false);
  assert.equal((await b.ask()).positions[cabin.view.me.id]?.x, 3);
  const current = await watch(database, a.id, now, false);
  assert.equal(current.union, 'Glass Harbor [GLAS]');
  assert.ok(current.registered);
  assert.match((await watchAction(database, a.id, 'leave:', now))!, /Union hall/);
  await b.run({ type: 'purchase', item: 'lamp' });
  assert.equal((await b.ask()).view.me.writs, 13);
  assert.equal((await a.ask()).view.me.writs, 17);
  await b.run({ type: 'donate', kind: 'lamp' });
  await a.run({ type: 'place', kind: 'lamp', x: 2, z: 2, turn: 0 });
  assert.ok((await a.order({ type: 'move', id: 1, x: 0, z: 1, turn: 1 })).refused);
  const planet = destinations.find((name) => name !== 'raum')!;
  await a.run({ type: 'jump', planet });
  for (const report of reports) {
    made.clock.now += 30000;
    assert.ok(await pay(database, a.id, game, report));
  }
  assert.equal((await a.ask()).view.me.writs, 24);
  await a.run({ type: 'purchase', item: 'insignia' });
  await a.run({ type: 'equip', item: 'insignia' });
  await a.run({ type: 'transfer', id: guest.id });
  const updated = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
  await b.run({ type: 'sigil', sigil: updated });
  assert.deepEqual((await a.crew()).unionKit?.sigil, updated);
  await b.run({ type: 'remove', id: cabin.view.me.id });
  assert.equal((await a.crew()).unionKit?.sigil, undefined);
  assert.deepEqual((await a.crew()).unionKit?.equipped, ['insignia']);
  await deleteSave(database, a.id, game);
  const last = await b.ask();
  assert.equal(last.view.union!.ship!.planet, planet);
  assert.equal(last.view.union!.ship!.props[0]!.kind, 'lamp');
  assert.equal(last.view.union!.leader, guest.id);
  const gone = await b.ask({ revision: last.revision, position: { x: 1, z: 3, yaw: 1 } });
  assert.deepEqual(Object.keys(gone.positions), [guest.id]);
  made.clock.now += 120000;
  const expired = await b.ask({ revision: last.revision, position: { x: 1, z: 2, yaw: 1 } });
  assert.equal(expired.view.me.aboard, '');
  assert.ok((await b.order({ type: 'purchase', item: 'lamp' })).refused);
});
test('hourly watch pays each pilot from the matching private vessel and restarts at the same day', async () => {
  const { database, visitor, made } = world();
  const a = await visitor('Mariner', 9);
  await a.ask();
  made.clock.now += DAY;
  const records = await population(database, made.clock.now);
  const { state } = await snapshot(database, made.clock.now);
  assert.equal(state.day, 20001);
  const rows = await database
    .prepare("SELECT pilot,json_extract(body,'$.crew.credits') AS credits FROM command_vessels")
    .all<{ pilot: string; credits: number }>();
  assert.ok(rows.results.length > 0);
  for (const { pilot, credits } of rows.results) {
    assert.equal(state.members[pilot]!.credits, credits);
    assert.equal(records[Number(pilot.slice(1))]!.bank, credits);
  }
  assert.ok(Object.keys(state.unions).length > 0);
  assert.deepEqual((await snapshot(database, made.clock.now)).state.count, state.count);
});

test('a completed objective without extraction earns participation but neither win task', async () => {
  const { visitor, database } = world();
  const captain = await visitor('Harbor', 22);
  const guest = await visitor('Devlin', 23);
  await captain.enter();
  await captain.run({ type: 'apply' });
  await captain.run(found);
  const passenger = (await guest.ask()).view.me;
  await captain.run({ type: 'invite', id: passenger.id });
  await guest.run({ type: 'accept', tag: 'GLAS' });
  const lead = (await captain.crew()).soldiers[0]!;
  const region = 'juniper/sower-fen';
  const receipt = {
    ...captain.witness,
    witnesses: [captain.witness, guest.witness],
    began: now - 120000,
    until: now,
    front: region,
    credits: 0,
    alloy: 0,
    shards: 0,
    deeds: { kind: 'hold', level: 3, region, won: false, home: false, kills: 0, rescues: 0, stands: 0, jobs: [] },
    sortie: sortie('failed-extract', [sent(lead)], { at: now, primary: true, credits: 0, level: 3 }),
  };
  assert.ok(await pay(database, captain.id, game, JSON.stringify(receipt)));
  const view = (await captain.ask()).view;
  assert.equal(view.me.writs, 5);
  assert.equal((await guest.ask()).view.me.writs, 5);
  assert.equal(view.union!.xp, 24);
  assert.equal(view.union!.victories, 0);
});

test('identical callsigns in separate save slots have independent tags, berth and orbit leases', async () => {
  const { visitor, database, made } = world();
  const first = await visitor('Aster', 21),
    second = await visitor('Aster', 22, 2, first.token),
    observer = await visitor('Beryl', 23);
  for (const [pilot, tag, name] of [
    [first, 'ALFA', 'Heron Seven'],
    [second, 'BETA', 'Azure Watch'],
  ] as const) {
    await pilot.enter();
    await pilot.run({ type: 'apply' });
    await pilot.run({ ...found, name, tag });
  }
  assert.deepEqual(
    (await unionTags(database, [first.witness, second.witness])).map(({ slot, tag }) => [slot, tag]),
    [
      [0, 'ALFA'],
      [2, 'BETA'],
    ],
  );
  await stay(database, 0, [], [], now);
  const seen = async () =>
    (await orbit(database, observer.id, 0, made.clock.now)).ships.flatMap(({ crew }) => crew.map(({ tag }) => tag));
  await orbit(database, first.id, 0, made.clock.now);
  assert.deepEqual(await seen(), ['ALFA']);
  await orbit(database, second.id, 2, ++made.clock.now);
  assert.deepEqual(await seen(), ['BETA']);
  await second.run({ type: 'pledge', credits: 6000 });
  await second.run({ type: 'frigate' });
  await second.run({ type: 'board' });
  await orbit(database, second.id, 2, ++made.clock.now);
  assert.deepEqual(await seen(), []);
  assert.equal((await watch(database, second.id, made.clock.now, false)).union, 'Azure Watch [BETA]');
  await second.run({ type: 'exit' });
  await orbit(database, second.id, 2, ++made.clock.now);
  assert.deepEqual(await seen(), ['BETA']);
  await second.run({ type: 'leave' });
  assert.deepEqual(await seen(), [undefined]);
  assert.equal((await first.ask()).view.me.tag, 'ALFA');
});
test('allied guests see the deck without private logs or building rights and lose it when the pact ends', async () => {
  const { visitor, made } = world();
  const owner = await visitor('Aster', 21),
    guest = await visitor('Beryl', 22);
  await owner.enter();
  await owner.run({ type: 'apply' });
  await owner.run(found);
  await owner.run({ type: 'pledge', credits: 6000 });
  await owner.run({ type: 'frigate' });
  await owner.run({ type: 'board' });
  await guest.enter();
  await guest.run({ type: 'apply' });
  await guest.run({ ...found, tag: 'NOVA', name: 'Nova Watch' });
  const visit = { type: 'visit', tag: 'GLAS' };
  assert.ok((await guest.order(visit)).refused);
  await owner.run({ type: 'ally', tag: 'NOVA' });
  await guest.run({ type: 'ally', tag: 'GLAS' });
  const landed = await guest.run(visit);
  const { id } = landed.view.me;
  assert.equal(landed.view.visiting!.tag, 'GLAS');
  assert.deepEqual(landed.view.visiting!.log, []);
  assert.ok((await guest.order({ type: 'style', paint: 2, light: 1 })).refused);
  const pose = (x: number) => guest.ask({ revision: landed.revision, position: { x, z: 2, yaw: 0 } });
  made.clock.now += 1000;
  await pose(4);
  made.clock.now--;
  await pose(2);
  made.clock.now++;
  assert.equal((await owner.ask()).positions[id]?.x, 4);
  await owner.run({ type: 'truce', tag: 'NOVA' });
  const after = await pose(3);
  assert.equal(after.view.me.aboard, '');
  assert.equal(after.view.visiting, null);
  assert.equal((await owner.ask()).positions[id], undefined);
});

test('a paid run racing a dismissal settles on the old roster before the leader changes it', async () => {
  const { visitor, database, made } = world();
  const a = await visitor('Glacier', 3),
    b = await visitor('Fjord', 4);
  await a.enter();
  await a.run({ type: 'apply' });
  const captain = (await a.run(found)).view.me;
  const mate = (await b.ask()).view.me;
  await a.run({ type: 'invite', id: mate.id });
  const { revision } = await b.run({ type: 'accept', tag: 'GLAS' });
  const batch = database.batch.bind(database);
  let injected = false;
  database.batch = async function <Row>(statements: Statement[]) {
    if (
      !injected &&
      statements.some((one) => 'sql' in one && String(one.sql).includes('UPDATE union_clock SET revision'))
    ) {
      injected = true;
      const run = { key: 'live-racing', members: [captain.id, mate.id], planet: 'raum', won: true, hard: true };
      await database
        .prepare('INSERT INTO union_events(receipt,body) VALUES(?1,?2)')
        .bind(run.key, JSON.stringify(run))
        .run();
    }
    return batch<Row>(statements);
  };
  const result = await a.order({ type: 'remove', id: mate.id }, revision);
  assert.equal(result.refused, null);
  assert.ok(injected);
  assert.equal(result.view.union!.missions, 1);
  assert.equal(result.view.me.writs, 17);
  const left = (await b.ask()).view.me;
  assert.equal(left.tag, '');
  assert.equal(left.writs, 17);
  assert.equal(await made.rows('union_events'), 0);
});

test('a cold fleet read leaves an existing watch untouched until the first Union visit', async () => {
  const { visitor, database } = world();
  const captain = await visitor('Captain', 55);
  const original = JSON.stringify(startWatch());
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(Math.floor(now / HOUR), original)
    .run();
  const before = await population(database, now);
  const row = await database.prepare('SELECT body FROM command_population WHERE id=1').first<{ body: string }>();
  assert.equal(row?.body, original);
  assert.equal((await snapshot(database, now)).revision, 0);
  const visit = await captain.ask();
  assert.ok(visit.view.directory.length);
  const after = await population(database, now);
  assert.ok(after.some((record, index) => record.bank < before[index]!.bank));
  assert.deepEqual(await population(database, now, true), after);
});

test('a mid-watch install runs one recruiting round against real balances without repeating departures', async () => {
  const { visitor, database } = world();
  const captain = await visitor('Admin', 52);
  await database.prepare('UPDATE union_clock SET enabled=0').run();
  const before = await population(database, now);
  await Promise.all([captain.ask(), captain.ask()]);
  const after = await population(database, now);
  const { state } = await snapshot(database, now);
  assert.ok(state.count['charter']! > 0);
  assert.ok(state.count['pledged']! > 0);
  assert.equal((await captain.ask()).view.me.name, 'Commander');
  assert.equal(Object.keys(state.unions).length, state.count['founded']);
  assert.deepEqual(
    after.map((row) => row.sorties),
    before.map((row) => row.sorties),
  );
  let debited = 0;
  after.forEach((record, index) => {
    assert.equal(record.bank, state.members['p' + index]!.credits);
    debited += before[index]!.bank - record.bank;
  });
  assert.equal(debited, state.count['charter']! + state.count['pledged']!);
});

test('the first visit can bring one ordinary AI invitation, never auto-joining or ignoring a pre-existing opt-out', async () => {
  const { visitor, database } = world();
  const a = await visitor('Hearth', 91);
  const b = await visitor('Quiet', 92);
  await database.prepare('INSERT INTO command_preferences(account_id, invites) VALUES(?1,0)').bind(b.id).run();
  assert.deepEqual((await b.ask()).view.me.invites, []);
  const initial = (await a.ask()).view;
  assert.equal(initial.me.tag, '');
  assert.equal(initial.me.invites.length, 1);
  const [offer] = initial.me.invites;
  assert.ok(
    offer && initial.people.some((person) => person.ai && person.id === offer.from && person.tag === offer.tag),
  );
  assert.deepEqual((await a.ask()).view.me.invites, initial.me.invites);
  const accepted = await a.run({ type: 'accept', tag: offer.tag });
  assert.equal(accepted.view.me.tag, offer.tag);
  assert.deepEqual(accepted.view.me.invites, []);
  await a.run({ type: 'leave' });
  assert.deepEqual((await a.ask()).view.me.invites, []);
  const quill = await visitor('Quill', 93);
  const candidate = (await quill.ask()).view.me.invites[0]!;
  await quill.run({ type: 'decline', tag: candidate.tag });
  assert.deepEqual((await quill.ask()).view.me.invites, []);
});
