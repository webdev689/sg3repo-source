import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { marketStock } from './marketStock.ts';
import { counters, marketFor, marketNames } from '../../../shared/crew/market.ts';
import { canAddress, courtResident, counterLines } from './courtResidents.ts';
import { stockFor, vendorGreeting } from '../../../shared/crew/marketStock.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { CourtSpeech } from './homeSpeech.ts';

function npc(id: string): Person {
  return {
    id,
    name: 'Sera',
    outfit: 0,
    role: 'Resident',
    lines: ['Morning.', 'Next.', 'Ask at the stall.'],
    track: [],
  };
}

test('only the three staffed shops in High Market accept trade inquiries', () => {
  for (let i = 0; i < 24; i++) {
    const resident = courtResident(npc('local-' + i));
    assert.equal(canAddress(resident), false);
    assert.equal(resident.lines.length, 1);
    assert.equal(resident.name, '');
    assert.equal(resident.role, '');
  }
  for (const key of ['vendor-2', 'vendor-4', 'vendor-02', 'envoy-4', 'visitor-1', 'toString']) {
    assert.equal(canAddress({ ...npc(key), role: 'Crimson representative' }), false);
  }
  const midnight = Date.UTC(2026, 11, 21);
  for (const [i, id] of counters.entries()) {
    const seller = courtResident(npc(['vendor-0', 'vendor-1', 'vendor-3'][i]!));
    assert.equal(marketFor(seller.id), id);
    assert.equal(canAddress(seller), true);
    assert.equal(seller.role, marketNames[id]);
    const prior = counterLines(seller, midnight - 1);
    const today = counterLines(seller, midnight);
    const stock = marketStock(id, midnight);
    assert.equal(today[0], vendorGreeting(id, stock.items));
    assert.equal(prior[0], vendorGreeting(id, marketStock(id, midnight - 1).items));
    if (id === 'convenience' || id === 'black') {
      assert.ok(stock.items.some((item) => today[0]!.includes(item.name)));
      assert.notEqual(prior[0], today[0]);
    }
    assert.equal(seller.lines.length, 1);
    assert.equal(today[1], seller.lines[0]);
  }
});

test('Black Market speech agrees with the current pledge, daily finish and weapon rack', () => {
  const seller = courtResident(npc('vendor-0'));
  for (let day = 0; day < 21; day++) {
    const time = day * 86_400_000;
    const [unpledged] = counterLines(seller, time, null);
    assert.match(unpledged!, /choose a foundry/i);
    for (const pledge of factions) {
      const { items } = stockFor('black', time, { pledge });
      const [said] = counterLines(seller, time, pledge);
      assert.equal(said, vendorGreeting('black', items));
      const weapon = items.find((item) => item.kind === 'weapon')!;
      const offer = items.find((item) => item.kind === 'skin') ?? items.find((item) => item.kind === 'part')!;
      assert.ok(said.includes(weapon.name) && !unpledged!.includes(weapon.name));
      assert.ok(said.includes(offer.name) && unpledged!.includes(offer.name));
    }
  }
});

test('the four envoys say their own three lines and point at landmarks instead of named citizens', () => {
  for (const [i, landmark] of ['presses', 'pumps', 'seed trays', 'watch post'].entries()) {
    const source = npc('envoy-' + i);
    const envoy = courtResident(source);
    assert.equal(canAddress(envoy), true);
    assert.equal(envoy.lines.length, 3);
    assert.ok(envoy.lines.at(-1)?.includes(landmark));
    assert.equal(source.lines.at(-1), 'Ask at the stall.');
  }
});

test('every line at a desk or counter is one breath, whatever the day’s stock and the crew’s home fill in', () => {
  const said = (line: string) => assert.ok(line.split(/\s+/).length <= 14, line);
  for (let day = 0; day < 400; day++)
    for (const pledge of factions)
      for (const id of counters) said(vendorGreeting(id, stockFor(id, day * 86_400_000, { pledge }).items));
  for (const index of factions.keys()) {
    const envoy = courtResident(npc('envoy-' + index));
    for (const pledge of [null, ...factions]) counterLines(envoy, 0, pledge).forEach(said);
  }
});

test('only a matched service record identifies a member of the portable squad', () => {
  const member = { ...npc('squad/123'), soldier: '123' };
  assert.ok(canAddress(member));
  assert.equal(canAddress(npc(member.id)), false);
  const wrong = { ...member, soldier: '456' };
  assert.equal(canAddress(wrong), false);
});

test('anonymous residents still trigger positional chatter with their original voice identity', () => {
  const commands: ScoreCommand[] = [];
  const speech = new CourtSpeech((event) => commands.push(event));
  const source = npc('local-13');
  source.lines = ['Bring me a seal.'];
  const vendor = courtResident(source);
  speech.follow([{ person: vendor, pose: { x: 2, z: 0, action: 'talk' } }], { x: 0, z: 0, yaw: 0 }, 60);
  const command = commands[0];
  assert.ok(command?.kind === 'blurb' && command.line);
  assert.equal(command.line.speaker, source.name);
  assert.equal(command.line.text, vendor.lines[0]);
  assert.notEqual(command.line.text, source.lines[0]);
  assert.equal(canAddress(vendor), false);
});

test('the four recruiting halls recognize their commander and direct other crews to the right ward', () => {
  const welcomes = new Set<string>();
  for (const [index, faction] of factions.entries()) {
    const envoy = courtResident(npc('envoy-' + index));
    for (const [other, pledge] of factions.entries()) {
      const lines = counterLines(envoy, 0, pledge);
      assert.deepEqual(lines.slice(1), envoy.lines.slice(1));
      assert.doesNotMatch(lines.join(' '), /pledge|allegiance/i);
      if (pledge === faction) welcomes.add(lines[0]!);
      else assert.ok(lines[0]!.includes(districts[other]!.name));
    }
    assert.deepEqual(counterLines(envoy, 0, null), envoy.lines);
  }
  assert.equal(welcomes.size, 4);
});
