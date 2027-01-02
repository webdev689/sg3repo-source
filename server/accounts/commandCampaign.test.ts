import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packArchive, readArchive } from './commandArchive.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { fieldStyles } from '../../shared/commanders.ts';
import { begin } from '../../shared/war/war.ts';
import { advance, identity, nameOf, pilot, POPULATION, startWatch } from './commandPopulation.ts';
import { campaign, ledger, policy, siteWeight, supply } from './commandCampaign.ts';
import { coach, organize, prepareFlight, rendezvous, reportFlight } from './commandCircles.ts';
import { heardRadio, witnessed } from './commandPeers.ts';
import { enlist, prepare, project } from './commandVessel.ts';
import { stow } from '../../shared/crew/storage.ts';
import { spareCargo } from '../../shared/crew/cargo.ts';
import { HOUR } from './limits.ts';

test('all 500 pilots change spending, risk and posting preferences when only one memory changes', () => {
  const fleet = startWatch();
  for (const [index, record] of fleet.entries()) {
    record.bank = 620;
    record.kit = 0;
    const alternate = structuredClone(record);
    const event = { at: 42, id: index ^ 1, site: 'tern' };
    record.temper!.stories.push({ ...event, kind: 'won' });
    alternate.temper!.stories.push({ ...event, kind: 'lost' });
    const push = policy(record, 43);
    const recover = policy(alternate, 43);
    assert.ok(push.danger > recover.danger && push.tempo > recover.tempo);
    assert.ok(siteWeight(push, 'tern/cold-harbor') > siteWeight(recover, 'tern/cold-harbor'));
    assert.equal(siteWeight(push, 'rusk/black-acre'), 0);
    assert.ok(recover.reserve > push.reserve);
    assert.equal(pilot(index, record, 43 * HOUR).mind!.campaign!.strategy, 'Press the advantage');
    assert.equal(pilot(index, alternate, 43 * HOUR).mind!.campaign!.strategy, 'Cover the retreat');
    // Exercise both spending floors against real, rotating prices for all four jobs.
    if (index < 4) {
      prepare(record, identity(index), 43 * HOUR, 1);
      prepare(alternate, identity(index), 43 * HOUR, 1);
      assert.ok(record.bank >= push.reserve && alternate.bank >= recover.reserve);
      assert.ok(record.bank < 620 && alternate.bank >= record.bank);
      assert.equal(record.bank, record.hold!.crew.credits);
      assert.equal(alternate.bank, alternate.hold!.crew.credits);
    }
    assert.equal(policy(record, 120).danger, policy(alternate, 120).danger);
  }
});

test('actual posting and attendance change under identical rolls after success or defeat', () => {
  const { fronts } = begin(1);
  const bold = startWatch();
  const careful = structuredClone(bold);
  const site = fronts[0]!.region.split('/')[0]!;
  for (const [index, record] of bold.entries()) {
    const event = { at: 19, id: index ^ 1, site };
    record.temper!.stories.push({ ...event, kind: 'won' });
    careful[index]!.temper!.stories.push({ ...event, kind: 'lost' });
  }
  advance(bold, 20, fronts, new Set());
  advance(careful, 20, fronts, new Set());
  assert.ok(bold.filter((row) => row.front).length > careful.filter((row) => row.front).length);
  const deployed = bold.filter(
    (row, index) => row.front && careful[index]!.front && row.front !== careful[index]!.front,
  );
  assert.ok(deployed.length > 0);
  assert.ok(
    bold.filter((row) => row.front.startsWith(site + '/')).length >
      careful.filter((row) => row.front.startsWith(site + '/')).length,
  );
});

test('a flight offer requires a later answer, a willing member and the same foundry', () => {
  const records = startWatch();
  const leader = ledger(records[0]!);
  const member = ledger(records[1]!);
  const allied = (id: number) => (id < 4 ? 'Crimson' : 'Jovian');
  records[0]!.xp = 30000;
  records[1]!.xp = 0;
  leader.leadership = 90;
  member.invitation = [0, 2];
  ledger(records[4]!).invitation = [0, 2];
  ledger(records[2]!).invitation = [0, 2];
  records[2]!.temper!.goal = 'Regroup';
  organize(records, [0, 1, 2, 4], 2, allied);
  assert.equal(member.leader, undefined);
  organize(records, [0, 2, 4], 3, allied);
  assert.equal(member.leader, undefined);
  assert.equal(ledger(records[4]!).leader, undefined);
  assert.ok(ledger(records[2]!).log.some((entry) => entry[1] === 'declined'));
  organize(records, [0, 1], 4, allied);
  assert.equal(member.leader, 0);
  assert.equal(member.mentor, 0);
  assert.equal(leader.protege, 1);
  const recruit = records[1]!.crew[0]!;
  const before = recruit[1];
  coach(records, 1, [1], 4, recruit);
  assert.equal(before, recruit[1]);
  coach(records, 1, [0, 1], 5, recruit);
  assert.equal(before + 1, recruit[1]);
  const profile = campaign(1, records[1]!, 5, nameOf);
  assert.equal(profile.mentor, nameOf(0));
  assert.ok(profile.history!.some((line) => line.includes('drill')));
  member.leadership = 100;
  leader.leadership = 5;
  organize(records, [0, 1], 48, allied);
  assert.equal(member.leader, 1);
  assert.equal(leader.leader, 1);
  organize(records, [], 480, allied);
  assert.equal(member.leader, undefined);
  assert.equal(leader.protege, undefined);
});

test('a radio truce settles only that dispute, even after more ordinary radio traffic', () => {
  const records = startWatch();
  const person = records[0]!;
  const calm = policy(person, 1);
  witnessed(records, 0, 1, 2, 'objected');
  const dispute = policy(person, 2);
  assert.ok(dispute.tempo < calm.tempo && dispute.reserve > calm.reserve);
  heardRadio(records, 0, 2, 'truce', 3);
  assert.deepEqual(policy(person, 3), dispute);
  heardRadio(records, 0, 1, 'truce', 4);
  assert.deepEqual(policy(person, 3), dispute);
  const archived = structuredClone(records.slice(0, 2));
  for (const record of archived) {
    for (const story of record.temper!.stories) if (story.topic === 'truce') story.kind = 'radio';
  }
  heardRadio(archived, 0, 1, 'route', 5);
  assert.deepEqual(policy(archived[0]!, 5), calm);
  heardRadio(records, 0, 1, 'route', 5);
  assert.deepEqual(policy(person, 5), calm);
  witnessed(records, 0, 1, 6, 'objected');
  assert.deepEqual(policy(person, 6), dispute);
});

test('a wingmate can decline a rival’s coaching and flight even when both still trust the leader', () => {
  const records = startWatch().slice(0, 4);
  const ready = new Set(records.keys());
  for (const [id, record] of records.entries()) {
    const book = ledger(record);
    book.leader = 0;
    book.partners = [...ready].filter((index) => index !== id);
    record.temper!.goal = 'Train the crew';
  }
  const trainee = records[1]!;
  ledger(trainee).mentor = 2;
  ledger(records[2]!).protege = 1;
  const recruit = trainee.crew[0]!;
  const before = recruit[1];
  const hour = Array.from({ length: 100 }, (_unused, i) => i + 5).find(
    (tick) => rendezvous(records, ready, tick).length,
  );
  assert.ok(hour);
  for (let tick = 1; tick <= 3; tick++) witnessed(records, 1, 2, tick, 'objected');
  assert.equal(pilot(1, trainee, 3 * HOUR).mind!.rival, nameOf(2));
  assert.equal(pilot(2, records[2]!, 3 * HOUR).mind!.rival, undefined);
  assert.deepEqual(rendezvous(records, ready, hour), [[0, 1, 3]]);
  coach(records, 1, [...ready], hour, recruit);
  assert.equal(recruit[1], before);
  heardRadio(records, 1, 2, 'truce', hour);
  assert.deepEqual(rendezvous(records, ready, hour), [[0, 1, 2, 3]]);
  coach(records, 1, [...ready], hour, recruit);
  assert.equal(recruit[1], before + 1);
});

test('a prearranged pair checks for a new rivalry before taking the same drop', () => {
  const { fronts } = begin(1);
  const watch = advance(startWatch(), 1, fronts, new Set());
  const first = watch.findIndex(
    (row, id) => id % 2 === 0 && row.order === 'On patrol' && watch[id + 1]!.order === 'On patrol',
  );
  assert.ok(first >= 0);
  const other = first + 1;
  const records = startWatch();
  for (const index of [first, other]) {
    const mind = records[index]!.temper!;
    mind.flight = { id: index ^ 1, until: 5 };
    mind.goal = 'Train the crew';
    mind.review = 5;
  }
  const friendly = structuredClone(records);
  for (let i = 0; i < 3; i++) witnessed(records, first, other, 0, 'objected');
  advance(records, 1, fronts, new Set());
  advance(friendly, 1, fronts, new Set());
  for (const index of [first, other]) {
    assert.equal(ledger(records[index]!).last, undefined);
    assert.equal(ledger(friendly[index]!).last?.[3], first);
  }
});

test('sales and assistance conserve AI supplies and funds, without charging a human or creating a pad', () => {
  const records = startWatch();
  const buyer = records[0]!;
  const vendor = records[1]!;
  buyer.bank = 600;
  vendor.bank = 400;
  enlist(buyer, identity(0), HOUR);
  const { crew } = enlist(vendor, identity(1), HOUR);
  stow(crew, { item: 'material', tier: 0, count: 3 });
  project(vendor);
  const combined = buyer.bank + vendor.bank;
  prepareFlight(records, [0], 2);
  assert.equal(ledger(buyer).stock, 0);
  assert.equal(supply(records, 1, 1, 2), false);
  prepareFlight(records, [0, 1], 2);
  assert.equal(buyer.bank + vendor.bank, combined);
  assert.equal(buyer.bank, 590);
  assert.equal(ledger(buyer).stock, 1);
  assert.equal(ledger(vendor).stock, 2);
  assert.equal(supply(records, 1, 0, 2), false);
  const trainee = records[2]!;
  trainee.bank = 0;
  enlist(trainee, identity(2), HOUR);
  ledger(vendor).protege = 2;
  const initial = vendor.temper!.reputation;
  prepareFlight(records, [1, 2], 3);
  assert.equal(trainee.bank, 0);
  assert.equal(vendor.bank, 410);
  assert.equal(spareCargo(crew, 'material'), 1);
  assert.equal(spareCargo(trainee.hold!.crew, 'material'), 1);
  assert.equal(spareCargo(buyer.hold!.crew, 'material'), 1);
  assert.equal(ledger(trainee).stock, 1);
  assert.equal(ledger(vendor).stock, 1);
  assert.equal(vendor.temper!.reputation, initial + 2);
  assert.equal(supply(records, 1, 3, 3), false);
  assert.ok(ledger(vendor).log.some((item) => item[1] === 'helped'));
  assert.ok(ledger(vendor).log.some((item) => item[1] === 'sold'));
  const former = ledger(vendor).leadership;
  reportFlight(records, [1, 2], 3, false, 2);
  assert.equal(ledger(vendor).leadership, former - 4);
});

test('trade uses live wallets, respects locked materials and leaves both vessels intact on refusal', () => {
  const records = startWatch();
  const buyer = records[0]!;
  const vendor = records[1]!;
  const to = enlist(buyer, identity(0), HOUR).crew;
  const from = enlist(vendor, identity(1), HOUR).crew;
  from.credits = Number.MAX_SAFE_INTEGER;
  to.credits = 600;
  stow(from, { item: 'material', tier: 0, count: 2 });
  stow(from, { item: 'material', tier: 0, count: 3 }, true);
  project(buyer);
  project(vendor);
  const before = structuredClone([from, to]);
  assert.equal(supply(records, 1, 0, 2), false);
  assert.deepEqual([from, to], before);
  from.credits = 50;
  to.credits = policy(buyer, 2).reserve;
  ledger(vendor).protege = 0;
  assert.equal(supply(records, 1, 0, 2), true);
  assert.equal(to.credits, policy(buyer, 2).reserve);
  assert.equal(from.credits, 50);
  assert.equal(buyer.bank, to.credits);
  assert.equal(vendor.bank, from.credits);
  assert.equal(spareCargo(from, 'material'), 1);
  assert.equal(spareCargo(to, 'material'), 1);
  assert.equal(from.goods!.find((item) => item.locked && item.kind === 'material')?.count, 3);
});

test('voluntary squads stay reciprocal through nine saved days, including pilots who decline for a week', async () => {
  const database = sqliteForTests();
  const { fronts } = begin(1);
  let records = startWatch();
  const circles = new Set<number>();
  const partners = new Set<number>();
  const kinds = new Set<string>();
  const sizes = new Set<number>();
  const names = records.map((row, id) => pilot(id, row, 0).pledge);
  const declined = new Set<number>();
  // Allow the first two days of the next week for a late invitation and a
  // flight together. The founder who turns down six offers is free to do so.
  const end = 9 * 24;
  for (let hour = 1; hour <= end; hour++) {
    advance(records, hour, fronts, new Set());
    for (const [id, record] of records.entries()) {
      const book = ledger(record);
      for (const [when, event] of book.log) {
        kinds.add(event);
        if (event === 'declined' && when === hour) declined.add(id);
      }
      assert.ok(record.bank >= 0 && book.stock >= 0 && book.stock <= 3);
      assert.ok(book.log.length <= 6 && book.partners.length <= 3);
      assert.ok(book.leadership >= 0 && book.leadership <= 100);
      if (book.leader !== undefined) {
        circles.add(id);
        assert.ok(book.partners.length > 0);
        assert.ok(book.leader === id || book.partners.includes(book.leader));
      }
      for (const other of book.partners) {
        assert.notEqual(other, id);
        assert.equal(names[other], names[id]);
        const member = ledger(records[other]!);
        assert.equal(member.leader, book.leader);
        assert.ok(member.partners.includes(id));
      }
      if (book.mentor !== undefined) assert.equal(ledger(records[book.mentor]!).protege, id);
      if (book.last?.[0] === hour) {
        const [, region, won, lead, size] = book.last;
        assert.ok(size >= 2 && size <= 4);
        assert.equal(record.acted, hour);
        assert.equal(record.front, region);
        assert.equal(record.losses === 0, won);
        assert.deepEqual(ledger(records[lead]!).last, book.last);
        partners.add(id);
        sizes.add(size);
      }
    }
    if (hour === 7 * 24) {
      // Nobody should be isolated by the matcher. A pilot still outside
      // a circle must actually have had a chance to join one.
      for (const id of records.keys()) assert.ok(circles.has(id) || declined.has(id), nameOf(id));
    }
    if (hour % 24 === 0) {
      const vessels = records.map((row) => row.hold && JSON.stringify(row.hold));
      // The watch is paged. Exercise the actual save and restore on every day,
      // including all the relationships and goals the next watch will use.
      const fleet = records.map(({ hold: _hold, ...row }) => row);
      assert.ok(Buffer.byteLength(JSON.stringify(fleet)) < 1_850_000);
      const stamp = 'day-' + hour;
      const { body, writes } = packArchive(database, fleet, stamp, 0);
      await database.batch([
        database
          .prepare(
            `INSERT INTO command_population(id,hour,body,stamp) VALUES(1,?1,?2,?3)
          ON CONFLICT(id) DO UPDATE SET hour=?1,body=?2,stamp=?3`,
          )
          .bind(hour, body, stamp),
        ...writes,
      ]);
      const size = await database
        .prepare('SELECT max(length(CAST(body AS BLOB))) AS bytes FROM command_pages')
        .first<{ bytes: number }>();
      assert.ok(size && size.bytes > 0 && size.bytes <= 720_000);
      assert.ok(Buffer.byteLength(body) < 720_000);
      records = (await readArchive(database, { body, hour }))!.records;
      assert.equal(JSON.stringify(records), JSON.stringify(fleet));
      for (const [id, raw] of vessels.entries())
        if (raw) {
          assert.ok(Buffer.byteLength(raw) < 450000);
          records[id]!.hold = JSON.parse(raw) as NonNullable<(typeof records)[number]['hold']>;
        }
    }
  }
  // Veteran crews should still have a reason to hold formation. Practice and concern
  // for the wounded cannot permanently override every other consideration.
  const fields = records.map((record, index) => pilot(index, record, end * HOUR).mind!.field!);
  assert.deepEqual(new Set(fields.map((field) => field.style)), new Set(fieldStyles));
  const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
  assert.ok(middle(fields.map((field) => field.focus)) < 80);
  assert.ok(middle(fields.map((field) => field.rescue)) < 80);
  assert.equal(circles.size, POPULATION);
  assert.equal(partners.size, POPULATION);
  assert.deepEqual(sizes, new Set([2, 3, 4]));
  for (const event of [
    'asked',
    'joined',
    'declined',
    'trained',
    'received',
    'sold',
    'objected',
    'settled',
    'succeeded',
    'left',
  ])
    assert.ok(kinds.has(event), event);
});

test('legacy pilots gain an empty ledger and history only from subsequent events', () => {
  const records = startWatch();
  const person = records[0]!;
  delete person.temper;
  delete person.campaign;
  const history = pilot(0, person, 0).mind!.campaign!;
  assert.equal(history.standing, 'Independent');
  assert.deepEqual(history.history, []);
  const before = person.bank;
  advance(records, 1, begin(1).fronts, new Set(['p0']));
  assert.equal(ledger(person).last, undefined);
  assert.equal(ledger(person).invitation, undefined);
  assert.equal(ledger(person).leader, undefined);
  assert.equal(person.bank, before);
});

test('the initial reaction fades by temperament while the location still matters to all 500 commanders', () => {
  const reactions = new Set<string>();
  for (const [index, person] of startWatch().entries()) {
    person.temper!.goal = 'Train the crew';
    ledger(person).last = [42, 'tern/cold-harbor', index % 2 === 0, index ^ 1, 2, 2];
    const immediate = policy(person, 43);
    assert.equal(immediate.strategy, index % 2 === 0 ? 'Press the advantage' : 'Cover the retreat');
    reactions.add(policy(person, 44).strategy);
    const later = policy(person, 50);
    assert.equal(later.strategy, 'Train the crew');
    assert.equal(later.tempo, 0);
    assert.equal(siteWeight(later, 'tern/cold-harbor'), index % 2 === 0 ? 36 : -36);
    assert.equal(siteWeight(policy(person, 115), 'tern/cold-harbor'), 0);
  }
  assert.deepEqual(reactions, new Set(['Press the advantage', 'Cover the retreat', 'Train the crew']));
});
