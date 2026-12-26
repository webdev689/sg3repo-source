import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fleet } from './fleet.ts';
import { GROUND, holdings, occupied } from './territory.ts';
import { begin, report, type Result, step, type War } from './war.ts';
import { HOUR_NOW, warWith } from './warForTests.ts';

test('the Axis, Lattice and rival musters together leave the last eight regions unexposed', () => {
  const friday = HOUR_NOW + ((42 - (HOUR_NOW % 168) + 168) % 168);
  for (const available of [9, 11]) {
    const map = warWith();
    let held = map.held.replaceAll('C', 'J');
    for (const region of GROUND.slice(0, available)) held = occupied({ held }, region, 'Crimson');
    const rests = Object.fromEntries(GROUND.slice(available).map((region) => [region, friday + 80]));
    const opened = step({ ...map, hour: friday - 1, held, rests }, friday);
    assert.equal(!!opened.axis, available === 11);
    assert.equal(opened.fronts.filter((fight) => fight.defender === 'Crimson').length, available - 8);
    assert.equal(holdings(step(opened, friday + 26)).get('Crimson'), 8);
  }
});

const campaign = () => step(begin(HOUR_NOW), HOUR_NOW + 3);
function sortie(war: War): Result {
  const { region, front: opened, attacker, hour } = war.orbits![0]!;
  return { id: 'mission', region, opened, level: 0, out: true, pledges: [attacker], fleet: { hour, secured: true } };
}

test('invalid mission facts cannot move ground, deliver freight, issue a receipt or change the watch', () => {
  const war = campaign();
  const valid = sortie(war);
  const seats = [valid.pledges[0]!];
  seats.length = 2;
  for (const change of [
    { out: 'false' },
    { out: 1 },
    { out: null },
    { pledges: null },
    { pledges: 'Jovian' },
    { pledges: seats },
    { id: {} },
    { id: '   ' },
    { level: 0.1 },
  ]) {
    const answer = report(war, { ...valid, ...change } as Result);
    assert.equal(answer.war, war);
    assert.equal(answer.moved, 0);
  }
});

test('a malformed optional relay observation never becomes a missed run or voids the ground mission', () => {
  const war = campaign();
  const { fleet, ...flight } = sortie(war);
  const ground = report(war, flight);
  assert.ok(ground.moved > 0 && ground.war.counted[0]?.delivery);
  for (const observation of [{ hour: fleet!.hour }, { ...fleet, secured: 'false' }, { ...fleet, hour: 'unknown' }]) {
    assert.deepEqual(report(war, { ...flight, fleet: observation } as Result), ground);
  }
});

test('a restored campaign with half the fleet state never assigns a surviving watch to new patrols', () => {
  const war = campaign();
  for (const absent of ['fleets', 'orbits'] as const) {
    const save = { ...war };
    delete save[absent];
    const active = step(save, war.hour);
    assert.ok(active.fleets && active.orbits);
    for (const watch of active.orbits)
      for (const side of [watch.attacker, watch.defender] as const) {
        const ship: Fleet = active.fleets[side];
        assert.equal(ship.region, watch.region);
        assert.equal(ship.front, watch.front);
        assert.equal(ship.route.length, 0);
      }
    assert.equal(step(active, active.hour), active);
  }
});

test('the final flight on one front cannot settle or damage a concurrent watch', () => {
  const war = campaign();
  const flight = sortie(war);
  const other = war.orbits![1]!;
  const fronts = war.fronts.map((front) => (front.region === flight.region ? { ...front, bar: 0.9999 } : front));
  const after = report({ ...war, fronts }, flight).war;
  assert.deepEqual(after.orbits, [other]);
  for (const side of [other.attacker, other.defender]) assert.deepEqual(after.fleets![side], war.fleets![side]);
  assert.equal(report(after, flight).war, after);
  const expiry = step(after, other.ends);
  assert.equal(expiry.orbits!.find((entry) => entry.region === other.region)?.winner, null);
  for (const side of [other.attacker, other.defender]) assert.deepEqual(expiry.fleets![side].hull, [92, 84, 92]);
});
