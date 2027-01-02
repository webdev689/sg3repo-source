// Two crews can use all the same serials. The human, each visitor, and a late
// controller must each see and settle only what they actually brought.
import assert from 'node:assert/strict';
import { encodePlan } from '../../shared/commandPlan.ts';
import { test } from 'node:test';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { fieldRecord } from '../../shared/crew/starfarer.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { SILENT, toldOf } from '../../shared/rooms/rally.ts';
import { settlePilot } from '../accounts/commandDebrief.ts';
import { returnedPay } from '../accounts/commandReturns.ts';
import { FILES, HOLD, idsOf, pads } from './missionForTests.ts';
import { reliefOf } from './missionRelief.ts';
import { equipmentOf } from './missionSeats.ts';
import { arrivedOf, goersOf } from './missionWords.ts';

function aboard(name: string) {
  const crew = crewOf(1, name).crew();
  const where = crew.soldiers[0]!.id;
  crew.itemSerial = Number.parseInt('private', 36);
  crew.goods = [{ id: 'iprivate', where, kind: 'medkit', count: 1, tier: 1, x: 0, y: 0 }];
  return crew;
}

function visitor(id: string, name: string) {
  const own = mustered(aboard(name), now)!.crew[0]!;
  const issued = { ...own, grade: { tier: 1, rarity: 'Uncommon', nickname: 'Secret gun' } };
  return {
    ...{ id, name, seed: 42, level: 17, vessel: 'Salt', union: 'North', task: 'Ready' },
    ...{ planet: 'Raum', online: true, sorties: 29, wins: 7, modules: 2, kit: 3, wing: 'Echo', listing: '' },
    pledge: 'Jovian',
    role: 'Scout',
    trait: 'Loyal',
    issued,
    supplies: { patch: 2, pouch: true, case: true },
  } as const;
}

test('an incomplete visiting issue cannot interrupt the human crew or displace a fit pilot', () => {
  const pilot = visitor('p42', 'Ash');
  const { issued } = pilot;
  const pack = issued.pack!;
  const invalid = [
    { person: { faction: pilot.pledge } },
    { person: { ...issued.person, traits: [null] } },
    { gun: { ...issued.gun, variant: 10 } },
    { held: 'unissued' },
    { secondaryHeld: issued.held },
    { secondaryHeld: 'g99' },
    { down: 'incomplete' },
    { pack: {} },
    { pack: { ...pack, width: pack.width + 1 } },
    { pack: { ...pack, items: [...pack.items, null] } },
    { pack: { ...pack, items: [...pack.items, ...pack.items] } },
    { pack: { ...pack, items: [{ ...pack.items[0], count: 10 }] } },
  ];
  for (const change of invalid) {
    const bad = { ...pilot, issued: { ...issued, ...change } };
    const read = (relief: unknown[]) =>
      arrivedOf(JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), relief }), now);
    const fresh = read([bad, pilot]);
    assert.equal(goersOf(fresh, []).length, 1);
    assert.equal(read([bad]).relief.length, 0);
    assert.deepEqual(fresh.relief, reliefOf([pilot]));
  }
});

test("an AI commander's starfarer wears the service dress their commander issued", () => {
  const pilot = visitor('p42', 'Ash');
  const uniform = { outfit: true, headgear: 2, sigil: { mark: 1, tint: 2, base: 0 } };
  const person = { ...pilot.issued.person, uniform };
  const [sent] = reliefOf([{ ...pilot, issued: { ...pilot.issued, person } }]);
  assert.deepEqual(toldOf(sent!).uniform, uniform);
  assert.equal('uniform' in toldOf(reliefOf([pilot])[0]!), false);
});

test('a private serial swap or recovery cancels countdown even if the public kit looks identical', async () => {
  const first = visitor('p42', 'Ash');
  const read = (change = first.issued) =>
    JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), relief: [{ ...first, issued: change }] });
  const fresh = arrivedOf(read(), now);
  const seat = { ...fresh, account: 'ada', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const check = (change: typeof first.issued) =>
    equipmentOf(
      [seat],
      () => Promise.resolve(read(change)),
      () => now,
    );
  assert.equal((await check(first.issued))(), false);
  assert.equal((await check({ ...first.issued, held: 'greplacement' }))(), true);
  assert.deepEqual(reliefOf([{ ...first, issued: { ...first.issued, unfit: 'Recovering' } }]), []);
  assert.deepEqual(reliefOf([{ ...first, issued: undefined }]), []);
  assert.deepEqual(reliefOf(JSON.parse(JSON.stringify([{ ...first, issued: undefined }]))), []);
});

for (const reinforce of [false, true]) {
  test(
    'actual serials and packs remain private with independent loot rolls and pay, takeover ' + reinforce,
    async () => {
      const crew = crewOf(2, 'Harrow');
      const visitors = [visitor('p42', 'Ash'), visitor('p43', 'Reed')];
      const room = pads(
        { ada: crew },
        {},
        undefined,
        undefined,
        visitors,
        reinforce ? () => Promise.resolve(true) : undefined,
      );
      const ada = await room.arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
      room.pass(3.3);
      const start = ada.rally!.start!;
      const padsUsed = reinforce ? [1, 2] : [2, 3];
      assert.doesNotMatch(JSON.stringify(ada.rally), /iprivate|Secret gun/);
      const { cargo, commanders } = JSON.parse(start.manifest) as {
        cargo: { packs: { items: { id: string }[] }[]; lots: unknown[] };
        commanders: { saved: { supplies: unknown; alias?: string } }[];
      };
      assert.equal(cargo.lots.length, 3);
      for (const [index, pad] of padsUsed.entries()) {
        const pilot = visitors[index]!;
        assert.deepEqual(start.soldiers[pad]!.gun, pilot.issued.gun);
        assert.equal(start.soldiers[pad]!.relief?.kit, pilot.issued.grade.tier);
        assert.equal(start.soldiers[pad]!.call, pilot.issued.person.call, 'the starfarer goes down as themself');
        assert.equal(start.soldiers[pad]!.relief?.name, pilot.name);
        if (reinforce) assert.deepEqual([start.names[pad], commanders[pad]!.saved.alias], [pilot.name, pilot.name]);
        assert.deepEqual(start.soldiers[pad]!.field, fieldRecord(pilot.issued.person));
        assert.equal(cargo.packs[pad]!.items[0]!.id, 'aboard-0');
        if (reinforce) assert.deepEqual(commanders[pad]!.saved.supplies, pilot.supplies);
      }
      ada.lands();
      room.pass(1);
      // The room must enforce ownership even if an older client still sends the shortcut.
      room.pass(0.2, () => ({ acts: ['holdPosition'] }));
      const mates = ada.state().squad.mates;
      assert.equal(mates.length, 3);
      for (const mate of mates) {
        assert.equal('holdAt' in mate, !padsUsed.includes(mate.slot), 'only the personal recruit holds');
      }
      if (reinforce) {
        const ben = await room.arrives('ben');
        ben.reinforce(start.receipt!);
        await settled();
        room.pass(0.1);
        assert.equal(ben.rally!.seat, 1);
        ben.lands();
        room.pass(1);
        assert.equal(ben.state().squad.me, 1);
        assert.doesNotMatch(JSON.stringify(ben.state()), /iprivate|Secret gun/);
      }
      room.over.done = room.over.how = true;
      room.over.status = ['standing', 'standing', 'standing', 'standing'];
      room.pass(0.5);
      assert.deepEqual(
        room.paid.map((pay) => pay.account),
        ['ada'],
      );
      const human = room.paid[0]!;
      assert.deepEqual(
        human.sortie.cargo?.map((pack) => pack.id),
        idsOf(crew),
      );
      assert.doesNotMatch(JSON.stringify(human.sortie), /iprivate|aboard-0/);
      assert.deepEqual(human.reliefPads, padsUsed);
      assert.equal(human.reliefPay?.length, 2);
      for (const [index, pay] of human.reliefPay.entries()) {
        const pad = padsUsed[index]!;
        const pilot = visitors[index]!;
        assert.equal(pay.pilot, pilot.id);
        assert.equal(pay.pad, pad);
        assert.equal(pay.sortie.id, human.sortie.id);
        const sortie = sortieOf(pay.sortie);
        assert.ok(sortie);
        assert.equal(sortie.team[pad]!.gun, pilot.issued.held);
        assert.equal(sortie.team[pad]!.id, pilot.issued.person.id);
        assert.equal(sortie.team[0]!.id, 'other-0');
        assert.equal(sortie.team[0]!.name, 'Squadmate 1');
        assert.equal(sortie.team[0]!.gun, undefined);
        assert.equal(sortie.cargo!.length, 1);
        assert.deepEqual(sortie.cargo![0]!.deployed, ['iprivate']);
        assert.equal(sortie.cargo![0]!.items[0]?.id, 'iprivate');
        assert.deepEqual(sortie.cargo![0]!.down, pilot.issued.down);
        const payment = returnedPay(pilot.id, pad, human.sortie, human.reliefPay);
        assert.ok(payment, 'the accounts accept each real room receipt, including a borrowed seat');
        const crew = aboard(pilot.name);
        assert.equal(settlePilot(crew, payment), true);
        assert.equal(crew.settledFlight, human.sortie.id);
        assert.equal(settlePilot(crew, payment), false, 'replayed receipts cannot train or pay twice');
      }
    },
  );
}

test('a Guard medic moves to defend the machine while the player stays at the landing', async () => {
  const tactics = { style: 'Guard', focus: 50, resolve: 50, caution: 50, rescue: 50 } as const;
  const medic = { ...visitor('p42', 'Ash'), role: 'Medic', tactics } as const;
  const room = pads({}, {}, undefined, undefined, [medic]);
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  ada.lands();
  room.pass(0.2);
  const start = ada.state();
  const from = start.squad.mates[0]!.p;
  room.pass(3);
  const end = ada.state();
  const to = end.squad.mates[0]!.p;
  assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 1);
  assert.ok(Math.hypot(end.p.x - start.p.x, end.p.z - start.p.z) < 0.1);
});

test('AI commanders finish an expedition, search it and call the way out while the player stands still', async () => {
  const pilots = [visitor('p42', 'Ash'), visitor('p43', 'Reed'), visitor('p45', 'Gray')];
  const room = pads({}, {}, undefined, undefined, pilots, () => Promise.resolve(true));
  const ada = await room.arrives('ada', { flight: { ...HOLD, kind: 'expedition', level: 0 }, ready: true });
  room.pass(3.3);
  ada.lands();
  const site = () =>
    (ada.state() as unknown as { expedition: { recovered: boolean; outcome: string | null } }).expedition;
  for (let seconds = 0; seconds < 420 && !site().outcome; seconds += 5) room.pass(5);
  assert.deepEqual([site().recovered, site().outcome], [true, 'out']);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  const found = room.paid[0]!.reliefPay!.map(({ sortie }) =>
    sortie.cargo![0]!.items.filter(({ id }) => id !== 'iprivate'),
  );
  assert.equal(found.length, 3);
  assert.ok(
    found.every((items) => items.length > 0),
    'each brings home what they found themselves',
  );
});

test('visitors ignore player orders and the room credits only the drill they actually used', async () => {
  const drill = { when: 'separated', act: 'regroup', by: 'any', then: 'none' } as const;
  const tactics = { style: 'Steady', focus: 50, resolve: 50, caution: 50, rescue: 50, drill } as const;
  const pilots = [
    { ...visitor('p42', 'Ash'), tactics },
    { ...visitor('p43', 'Reed'), tactics: { ...tactics, drill: { ...drill, when: 'extract' as const } } },
  ];
  const room = pads({}, {}, undefined, undefined, pilots);
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  const start = ada.rally!.start!;
  assert.deepEqual(start.soldiers[1]!.relief!.tactics?.drill, drill);
  ada.lands();
  room.pass(0.5);
  room.pass(0.1, () => ({ acts: ['holdPosition'] }));
  assert.equal(
    ada.state().squad.mates.some((mate) => 'holdAt' in mate),
    false,
  );
  room.pass(4, () => ({ x: 1, sprint: true }));
  const { p, squad } = ada.state();
  const [trained, other] = squad.mates.map((mate) => Math.hypot(p.x - mate.p.x, p.z - mate.p.z));
  assert.ok(trained! < 12, 'their training brings them back whenever they are separated');
  assert.ok(other! > 20, 'the other goes about their own work');
  room.pass(0.1, () => ({ acts: ['follow'] }));
  room.pass(0.5);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  const human = room.paid[0]!;
  assert.deepEqual(
    human.reliefPay?.map((receipt) => receipt.drill),
    [drill, undefined],
  );
  assert.deepEqual(returnedPay('p42', 1, human.sortie, human.reliefPay)?.drill, drill);
  assert.doesNotMatch(JSON.stringify(human.sortie), /drill|regroup/);
});

test('a trained visitor selects the first applicable backup in the live room and returns only local evidence', async () => {
  const plan = encodePlan(8, 8, 4, 1);
  const backup = encodePlan(8, 0, 2, 3);
  const reserve = encodePlan(32, 0, 4, 5);
  const tactics = {
    style: 'Steady',
    focus: 50,
    resolve: 50,
    caution: 50,
    rescue: 50,
    priority: 2,
    plan,
    backup,
    reserve,
  } as const;
  const pilots = [
    { ...visitor('p42', 'Ash'), tactics },
    { ...visitor('p43', 'Reed'), tactics: { ...tactics, backup: plan } },
  ];
  const room = pads({}, {}, undefined, undefined, pilots);
  const ada = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  const start = ada.rally!.start!;
  assert.deepEqual(start.soldiers[1]!.relief?.tactics, tactics);
  assert.equal(start.soldiers[2]!.relief?.tactics, undefined);
  ada.lands();
  room.pass(7);
  room.over.how = room.over.done = true;
  room.pass(0.5);
  const human = room.paid[0]!;
  const own = returnedPay('p42', 1, human.sortie, human.reliefPay);
  assert.deepEqual(
    own?.samples?.filter((note) => note.sample & 4096).map((note) => note.plan),
    [backup],
  );
  assert.equal(human.reliefPay?.[1]?.samples?.some((note) => note.sample & 4096) ?? false, false);
  assert.doesNotMatch(JSON.stringify(human.sortie), /sample|regrouped/);
});
