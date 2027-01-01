import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin } from '../../shared/war/war.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { accounts } from './accountsForTests.ts';
import { readArchive } from './commandArchive.ts';
import { HOUR } from './limits.ts';
import { advance, pilot, population, startWatch } from './commandPopulation.ts';
import { agePeers, heardRadio } from './commandPeers.ts';
import { feeling, learned, pace, returned, risk } from './commandTemper.ts';

test('repeated experiences can change the dominant trait, watch tempo and risk while identity persists', () => {
  const records = startWatch();
  const index = records.findIndex((row, id) => pilot(id, row, now).trait === 'Bold');
  const row = records[index]!;
  const person = row.temper!;
  const before = pilot(index, row, now);
  assert.equal(before.trait, 'Bold');
  for (let i = 0; i < 24; i++) learned(person, false, 4, true);
  const changed = pilot(index, row, now + HOUR);
  assert.notEqual(changed.trait, before.trait);
  assert.equal(changed.id, before.id);
  assert.equal(changed.name, before.name);
  assert.equal(changed.wing, before.wing);
  assert.equal(changed.vessel, before.vessel);
  assert.equal(feeling(person), 'Shaken');
  assert.equal(risk(person), -1);
  const cautious = { ...person, drive: 10, fatigue: 88, goal: 'Regroup' as const };
  const eager = { ...person, drive: 90, fatigue: 0, goal: 'Upgrade kit' as const };
  assert.ok(pace(index, cautious) < pace(index, eager));
  for (let i = 0; i < 60; i++) learned(person, true, 3);
  assert.equal(risk(person), 1);
  assert.equal(person.nerve, 100);
  assert.equal(person.spirit, 100);
  assert.equal(person.fatigue, 100);
  assert.equal(person.reputation, 62);
});

test('an actual missed extraction, rescue and last stand affect different parts of a pilot’s outlook', () => {
  const pilot = startWatch()[10]!.temper!;
  const before = { ...pilot };
  returned(pilot, { status: 'left', level: 4, aid: true, lastStand: true, rescued: false });
  assert.ok(pilot.nerve < before.nerve);
  assert.ok(pilot.fatigue > before.fatigue);
  assert.ok(pilot.reputation > before.reputation);
  assert.equal(feeling(pilot), 'Shaken');
  assert.deepEqual(pilot.stories, []);
  const loyal = pilot.loyalty;
  returned(pilot, { status: 'carried', level: 2, aid: false, lastStand: false, rescued: true });
  assert.equal(pilot.loyalty, loyal + 6);
  assert.ok(pilot.warmth > before.warmth);
});

test('empty-room plans become joint operations, never two deployments or credit for an absent partner', () => {
  const records = startWatch();
  const { fronts } = begin(1);
  const leave = new Set(['p15']);
  const engaged = new Set<number>();
  let plans = 0;
  for (let hour = 1; hour <= 36; hour++) {
    const pending = records.map((row) => row.temper!.flight);
    const previous = records.map((row) => row.sorties);
    advance(records, hour, fronts, leave);
    for (const [index, row] of records.entries()) {
      const person = row.temper!;
      const plan = pending[index];
      if (person.stories.length) engaged.add(index);
      if (plan && plan.until >= hour && row.acted === hour && !person.flight) {
        const mate = records[plan.id]!;
        assert.equal(mate.front, row.front);
        assert.equal(mate.order, row.order);
        assert.equal(mate.losses === 0, row.losses === 0);
        assert.equal(mate.acted, hour);
        assert.equal(mate.sorties - previous[plan.id]!, 1);
        assert.equal(row.sorties - previous[index]!, 1);
        assert.ok(row.front);
        plans++;
      }
      assert.ok(person.peers.length <= 6 && person.stories.length <= 5);
      assert.ok(person.peers.every((peer) => peer.id !== index && peer.id !== 15));
      if (person.heard) {
        assert.notEqual(person.heard.story.id, index);
        assert.notEqual(person.heard.source, index);
        assert.notEqual(person.heard.source, person.heard.story.id);
        const { story } = person.heard;
        if (story.kind === 'lost') {
          // A first-hand warning can change the listener's outlook on the front.
          assert.ok(story.site);
          assert.ok(story.at <= hour && hour - story.at <= 72);
          assert.match(pilot(index, row, hour * HOUR).mind!.rumor!, /had a rough run/);
        } else assert.ok(['won', 'helped', 'argued', 'reconciled'].includes(story.kind));
      }
    }
  }
  const index = records.findIndex((row) => row.temper!.landmark?.kind === 'won');
  assert.ok(index >= 0);
  const veteran = records[index]!;
  agePeers(veteran, 24 * 90);
  assert.equal(veteran.temper!.stories.length, 0);
  assert.match(pilot(index, veteran, 24 * 90 * HOUR).mind!.memory!, /finished a run/);
  agePeers(veteran, 24 * 200);
  assert.equal(pilot(index, veteran, 24 * 200 * HOUR).mind!.memory, undefined);
  assert.ok(plans > 100);
  assert.ok(engaged.size > 470);
  assert.equal(records[15]!.temper!.stories.length, 0);
});

test('old service archives inherit earned trust, without invented memories, and save once on the next watch', async () => {
  const {
    deps: { database },
  } = accounts();
  const legacy = startWatch();
  for (const row of legacy) delete row.temper;
  const hour = Math.floor(now / HOUR);
  legacy[0]!.trust = 10;
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(hour, JSON.stringify(legacy))
    .run();
  const old = await population(database, now);
  const view = pilot(0, old[0]!, now);
  assert.equal(view.mind!.friend, pilot(1, old[1]!, now).name);
  assert.equal(view.mind!.memory, undefined);
  assert.equal(view.mind!.rumor, undefined);
  assert.equal(view.sorties, legacy[0]!.sorties);
  const sameHour = await database.prepare('SELECT body FROM command_population WHERE id=1').first<{ body: string }>();
  assert.equal(sameHour?.body, JSON.stringify(legacy));
  assert.equal(await database.prepare('SELECT page FROM command_pages').first(), null);
  const updated = await population(database, now + HOUR);
  const saved = await database
    .prepare('SELECT body, hour FROM command_population WHERE id = 1')
    .first<{ body: string; hour: number }>();
  const restored = await readArchive(database, saved!);
  assert.equal(restored?.founded, hour + 1);
  assert.equal(JSON.stringify(restored?.records), JSON.stringify(updated));
});

test('exchange and sortie cursors survive concurrent workers, delay, older rows and unrelated input', async () => {
  const {
    deps: { database },
  } = accounts();
  await database
    .prepare("INSERT INTO command_flights(receipt,owner,pilots,until) VALUES('private','guest','[\"p0\",\"p1\"]',?1)")
    .bind(now + 4 * HOUR)
    .run();
  const original = await population(database, now);
  const talk = (left: string, right: string, topic: string) =>
    database
      .prepare('INSERT INTO command_conversations(pilot,peer,topic,at) VALUES(?1,?2,?3,?4)')
      .bind(left, right, topic, now)
      .run();
  await talk('p0', 'p1', 'trust');
  await talk('p500', 'p1', 'trust');
  await talk('p0', 'p0', 'trust');
  await talk('p0', 'p1', 'private words');
  await database
    .prepare("INSERT INTO command_sorties(receipt,pilot,at,won,result) VALUES('mission','p0',?1,1,?2)")
    .bind(now, JSON.stringify({ status: 'left', aid: true, rescued: false, lastStand: true, level: 3 }))
    .run();
  const [first, second] = await Promise.all([population(database, now + HOUR), population(database, now + HOUR)]);
  const item = first[0]!;
  assert.deepEqual(first, second);
  assert.equal(item.temper!.peers[0]!.trust, 56);
  assert.equal(first[1]!.temper!.peers[0]!.trust, 56);
  assert.equal(item.sorties, original[0]!.sorties + 1);
  assert.ok(item.temper!.nerve < original[0]!.temper!.nerve);
  assert.ok(item.temper!.reputation > original[0]!.temper!.reputation);
  assert.doesNotMatch(JSON.stringify(first), /private words|guest|mission/);
  assert.match(pilot(0, item, now + HOUR).mind!.memory!, /rendezvous/);
  const cursor = await database
    .prepare('SELECT last_seq,last_talk FROM command_population')
    .first<{ last_seq: number; last_talk: number }>();
  assert.equal(cursor!.last_seq, 1);
  assert.equal(cursor!.last_talk, 4);
  const later = await population(database, now + HOUR * 2);
  assert.equal(later[0]!.temper!.peers[0]!.trust, 56);
  assert.equal(later[0]!.sorties, item.sorties);
  await talk('p0', 'p1', 'truce');
  const last = await population(database, now + HOUR * 3);
  assert.equal(last[0]!.temper!.peers[0]!.trust, 62);
});

test('pilots with no surviving wing bond can choose a trusted ally, even if a foreign friend is closer', () => {
  const records = startWatch();
  for (let hour = 1; hour <= 9; hour++) {
    if (hour < 6) heardRadio(records, 0, 2, 'trust', hour);
    heardRadio(records, 0, 4, 'trust', hour);
  }
  advance(records, 10, begin(1).fronts, new Set(['p0', 'p2', 'p4']));
  assert.equal(records[0]!.partner, 2);
  assert.equal(records[2]!.partner, 0);
  assert.ok(records[0]!.trust > 0);
  assert.notEqual(records[4]!.partner, 0);
});

test('a radio truce repairs a dispute, stale chatter fades, long absence retires weak ties', () => {
  const records = startWatch();
  const record = records[7]!;
  const person = record.temper!;
  heardRadio(records, 7, 6, 'race', 3);
  person.peers[0]!.resentment = 45;
  assert.equal(pilot(7, record, now).mind!.rival, pilot(6, records[6]!, now).name);
  heardRadio(records, 7, 6, 'truce', 4);
  assert.equal(pilot(7, record, now).mind!.rival, undefined);
  assert.match(pilot(7, record, now).mind!.memory!, /differences/);
  agePeers(record, 24 * 62);
  assert.equal(person.peers.length, 0);
  assert.equal(person.stories.length, 0);
});
