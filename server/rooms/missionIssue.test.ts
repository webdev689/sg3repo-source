// Two crews can use all the same serials. The human, each visitor, and a late
// controller must each see and settle only what they actually brought.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { fieldRecord } from '../../shared/crew/starfarer.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { SILENT } from '../../shared/rooms/rally.ts';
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
        commanders: { saved: { supplies: unknown } }[];
      };
      assert.equal(cargo.lots.length, 3);
      for (const [index, pad] of padsUsed.entries()) {
        const pilot = visitors[index]!;
        assert.deepEqual(start.soldiers[pad]!.gun, pilot.issued.gun);
        assert.equal(start.soldiers[pad]!.relief?.kit, pilot.issued.grade.tier);
        assert.deepEqual(start.soldiers[pad]!.field, fieldRecord(pilot.issued.person));
        assert.equal(cargo.packs[pad]!.items[0]!.id, 'aboard-0');
        if (reinforce) assert.deepEqual(commanders[pad]!.saved.supplies, pilot.supplies);
      }
      ada.lands();
      room.pass(1);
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
