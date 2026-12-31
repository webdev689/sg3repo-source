import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pilot } from '../../shared/commanders.ts';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { sayOf, SILENT } from '../../shared/rooms/rally.ts';
import { FILES, HOLD, idsOf, pads } from './missionForTests.ts';
import { reliefOf, reserves } from './missionRelief.ts';
import { equipmentOf } from './missionSeats.ts';
import { arrivedOf, goersOf } from './missionWords.ts';

const medic: Pilot = {
  ...{ id: 'pilot-42', seed: 42, name: 'Ash', level: 17, vessel: 'Salt', union: 'North', task: 'Ready' },
  ...{ planet: 'Raum', online: true, sorties: 29, wins: 7, modules: 2, kit: 3, wing: 'Echo', listing: '' },
  pledge: 'Jovian',
  role: 'Medic',
  trait: 'Loyal',
};
const scout: Pilot = { ...medic, id: 'pilot-43', name: 'Reed', role: 'Scout', trait: 'Bold', seed: 43 };
const gunner: Pilot = { ...medic, id: 'pilot-44', name: 'Dale', role: 'Gunner', seed: 44 };
const relief = [medic, scout, gunner];

test('the room issues a persistent soldier for each AI and filters duplicates and the opposing side', () => {
  const team = reliefOf([null, {}, { ...medic, kit: 99 }, medic, medic, { ...scout, pledge: 'Dorset' }]);
  assert.equal(team.length, 2);
  assert.deepEqual(team[0], reliefOf([medic])[0]);
  assert.equal(team[0]!.field?.skill, 'F1');
  assert.deepEqual(team[0]!.field?.drills, ['Rescue']);
  assert.equal(team[0]!.call, 'AI Ash');
  assert.equal(team[1]!.gun?.variant, 5);
  assert.deepEqual(reserves(team, 'Jovian').relief, [team[0]]);
  assert.deepEqual(reserves(team, 'Crimson'), {});
  assert.deepEqual(sayOf(JSON.stringify({ ...SILENT, relief })), SILENT);
  assert.deepEqual(arrivedOf(JSON.stringify({ file: JSON.stringify({ ...FILES.ada, relief }) }), 0).relief, []);
});

test('only the account service may assign relief, and a withdrawn invitation invalidates the countdown', async () => {
  const read = (assigned: Pilot[]) =>
    JSON.stringify({ slot: 0, file: JSON.stringify(FILES.ada), crew: null, relief: assigned });
  const fresh = arrivedOf(read(relief), 0);
  const seat = { ...fresh, account: 'ada', options: 0, say: SILENT, goers: goersOf(fresh, []) };
  const check = (assigned: Pilot[]) =>
    equipmentOf(
      [seat],
      () => Promise.resolve(read(assigned)),
      () => 0,
    );
  assert.equal((await check(relief))(), false);
  assert.equal((await check([]))(), true);
  assert.deepEqual(seat.relief, []);
  assert.equal(seat.goers.length, 1);
});

test('an AI never displaces selected crew or gains a human seat, cargo, vote or reward', async () => {
  const crew = crewOf(2, 'Harrow');
  const { arrives, pass, over, counted, paid } = pads({ ada: crew }, {}, undefined, undefined, relief);
  const ada = await arrives('ada', { flight: HOLD, squad: idsOf(crew), ready: true });
  pass(3.3);
  const { soldiers, names, manifest } = ada.rally!.start!;
  assert.deepEqual(names, ['Harrow']);
  assert.deepEqual(
    soldiers.map((one) => one.relief?.id),
    [undefined, undefined, medic.id, scout.id],
  );
  assert.ok(!manifest.includes(medic.id));
  assert.match(manifest, /"role":"Medic"/);
  ada.lands();
  pass(1);
  assert.equal(ada.state().squad.mates.length, 3);
  over.how = over.done = true;
  pass(0.5);
  assert.deepEqual(
    paid.map((each) => each.account),
    ['ada'],
  );
  const receipt = paid[0]!;
  assert.deepEqual(receipt.relief, [medic.id, scout.id]);
  const trusted = sortieOf(receipt.sortie);
  assert.ok(trusted);
  assert.deepEqual(
    trusted.cargo?.map((pack) => pack.id),
    idsOf(crew),
  );
  assert.deepEqual(
    trusted.team.map((sent) => sent.id),
    [...idsOf(crew), 'other-2', 'other-3'],
  );
  assert.deepEqual(counted[0]?.pledges, ['Jovian']);
  assert.ok(counted[0]?.voters?.every((one) => one.account === 'ada'));
});

test('a human joins during countdown and retakes their own seat after disconnect with the same relief', async () => {
  const { arrives, pass, gone, restarts } = pads({}, {}, undefined, undefined, relief);
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(1);
  assert.ok(ada.rally!.count);
  const ben = await arrives('ben');
  pass(0.2);
  assert.equal(ada.rally!.count, null);
  ben.says({ ready: true });
  pass(3.3);
  const start = ada.rally!.start!;
  assert.deepEqual(start.names, ['Harrow', 'Quill']);
  assert.deepEqual(
    start.soldiers.map((one) => one.relief?.id),
    [undefined, undefined, medic.id, scout.id],
  );
  for (const person of [ada, ben]) person.lands();
  pass(0.4);
  gone(ben);
  pass(2.5);
  const back = await arrives('ben');
  assert.equal(back.rally!.seat, 1);
  assert.equal(back.rally!.start!.receipt, start.receipt);
  assert.deepEqual(back.rally!.start!.soldiers, start.soldiers);
  back.lands();
  pass(1);
  assert.equal(back.state().squad.mates.length, 3);
  assert.equal(restarts.count, 0);
});

test('four humans take every pad and a private launch stays private', async () => {
  const files = { cal: { ...FILES.ben, alias: 'River' }, dex: { ...FILES.ben, alias: 'Low' } };
  const { arrives, pass } = pads({}, files, undefined, undefined, relief);
  const lead = await arrives('ada', { flight: HOLD, ready: true });
  for (const who of ['ben', 'cal', 'dex']) await arrives(who, { ready: true });
  pass(3.3);
  assert.equal(lead.rally!.start!.names.length, 4);
  assert.ok(lead.rally!.start!.soldiers.every((one) => !one.relief));
  const local = pads();
  const solo = await local.arrives('ada', { flight: HOLD, ready: true });
  local.pass(3.3);
  assert.equal(solo.rally!.start!.soldiers.length, 1);
});
