import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addVote } from './council.ts';
import { type Fleet, WATCH } from './fleet.ts';
import { dispatch } from './fleetOrders.ts';
import { GROUND, holderOf, occupied } from './territory.ts';
import { begin, report, step, type War } from './war.ts';
import { HOUR_NOW as hour, warWith } from './warForTests.ts';

const target = { region: 'thorn/hollow-mouth', attacker: 'Jovian', defender: 'Crimson' } as const;
function patrols(): War {
  const { fleets, orbits, ...quiet } = warWith();
  assert.ok(fleets && orbits);
  return dispatch(quiet);
}

function assign(war: War, order: Partial<Fleet>) {
  const fleets = war.fleets!;
  return { ...war, fleets: { ...fleets, Crimson: { ...fleets.Crimson, ...order } } };
}

const advance = (war: War) => dispatch({ ...war, hour: war.hour + 1 });
const seize = (war: War) =>
  report(war, {
    id: 'seize',
    region: target.region,
    opened: hour,
    pledges: [target.attacker],
    level: 4,
    out: true,
  }).war;

test('a launched Council front retains its priority after the next ballot and a repair cycle', () => {
  const initial = begin(hour);
  const region = initial.councils!.Saturnian.choices[0]!.region;
  const supported = addVote(initial, 'Saturnian', hour, region);
  const launched = step(supported, hour + 48);
  const later = step(JSON.parse(JSON.stringify(launched)) as War, hour + 76);
  assert.equal(later.councils!.Saturnian.previous?.status, 'abstained');
  const fleet = later.fleets!.Saturnian;
  assert.equal(fleet.region, region);
  assert.equal(fleet.front, hour + 48);
  assert.ok(fleet.since > hour + 72);
  assert.equal(fleet.council, true);
  assert.equal(later.fronts.find((front) => front.region === region)!.council, true);
});

test('a captured destination redirects an incoming recovery fleet before its next jump', () => {
  const war = assign(patrols(), {
    order: 'recovery',
    hull: [75, 0, 50],
    region: target.region,
    at: 'nacre',
    route: ['thorn'],
    since: hour - 2,
    until: hour + 1,
  });
  const updated = seize({ ...war, fronts: warWith({ ...target, bar: 0.9999 }).fronts });
  assert.equal(holderOf(updated, target.region), target.attacker);
  const fleet = updated.fleets!.Crimson;
  assert.equal(fleet.at, 'nacre');
  assert.equal(holderOf(updated, fleet.region), 'Crimson');
  assert.notEqual(fleet.route[0], 'thorn');
  const next = advance(updated).fleets!.Crimson;
  assert.equal(next.at, fleet.route[0]);
  assert.deepEqual(next.hull, fleet.hull);
  assert.equal(next.until, hour + 5);
});

test('a berth lost partway through repairs cannot release a partially repaired fleet', () => {
  const war = assign(patrols(), {
    order: 'recovery',
    hull: [100, 50, 100],
    region: target.region,
    at: 'thorn',
    route: [],
    since: hour - 2,
    until: hour + 2,
  });
  const captured = seize({ ...war, fronts: warWith({ ...target, bar: 0.9999 }).fronts });
  const redirected = captured.fleets!.Crimson;
  assert.equal(redirected.order, 'recovery');
  assert.equal(holderOf(captured, redirected.region), 'Crimson');
  assert.deepEqual(redirected.hull, war.fleets.Crimson.hull);
  const arrival = advance(captured);
  assert.deepEqual(arrival.fleets!.Crimson.hull, redirected.hull);
  const partial = advance(arrival);
  assert.deepEqual(partial.fleets!.Crimson.hull, [100, 75, 100]);
  assert.equal(advance(partial).fleets!.Crimson.order, 'patrol');
});

test('an intercepted invasion changes to defence or escort when both fleets reach orbit', () => {
  const idle = patrols();
  const war = dispatch({
    ...idle,
    fronts: warWith(target).fronts,
    fleets: { ...idle.fleets!, Jovian: { ...idle.fleets!.Jovian, region: 'thorn/glass-quarry', at: 'thorn' } },
  });
  assert.equal(war.fleets!.Crimson.order, 'interception');
  assert.equal(war.orbits!.length, 0);
  const near = advance(war);
  assert.equal(near.fleets!.Crimson.order, 'interception');
  const arrived = advance(near);
  assert.equal(arrived.orbits!.length, 1);
  assert.equal(arrived.fleets!.Crimson.order, 'defense');
  const escort = advance({ ...near, posts: { [target.region]: { owner: 'Crimson', loads: 2, source: null } } });
  assert.equal(escort.fleets!.Crimson.order, 'escort');
});

test('same-hour dispatch cannot cross a second border or issue a second repair', () => {
  const travelling = advance(dispatch({ ...patrols(), fronts: warWith(target).fronts }));
  assert.equal(travelling.fleets!.Crimson.route.length, 1);
  assert.deepEqual(dispatch(travelling), travelling);
  const partial = advance(assign(patrols(), { order: 'recovery', hull: [50, 0, 100], until: hour + 4 }));
  assert.deepEqual(partial.fleets!.Crimson.hull, [75, 25, 100]);
  assert.deepEqual(dispatch(partial), partial);
});

test('a mission ending a front immediately supplies both a patrol and a local repair deadline', () => {
  const idle = patrols();
  // Both fleets are over Thorn. The damaged defender has no repair berth on another world.
  let held = idle.held;
  for (const region of GROUND) {
    if (holderOf(idle, region) === 'Crimson') held = occupied({ held }, region, 'Saturnian');
  }
  held = occupied({ held }, target.region, 'Crimson');
  held = occupied({ held }, 'thorn/needle-field', 'Crimson');
  const waiting = assign(idle, { at: 'thorn', region: target.region, hull: [53, 10, 100] });
  const both = dispatch({
    ...waiting,
    held,
    fronts: warWith({ ...target, bar: 0.9999 }).fronts,
    fleets: { ...waiting.fleets, Jovian: { ...waiting.fleets.Jovian, region: 'thorn/glass-quarry', at: 'thorn' } },
  });
  assert.equal(both.orbits!.length, 1);
  const closed = seize(both);
  assert.equal(closed.orbits!.length, 0);
  assert.equal(closed.fleets!.Jovian.order, 'patrol');
  assert.equal(closed.fleets!.Jovian.until, hour + WATCH);
  assert.equal(closed.fleets!.Crimson.order, 'recovery');
  assert.equal(closed.fleets!.Crimson.until, hour + 4);
  assert.equal(closed.fleets!.Crimson.hull[1], 0);
  assert.equal(advance(closed).fleets!.Crimson.hull[1], 25);
});

test('gas worlds and fronts ending at the last possible watch hour receive no fleet assignments', () => {
  const idle = patrols();
  for (const front of [
    { ...target, region: 'aurum/crown-spar', attacker: 'Crimson', defender: 'Jovian' } as const,
    { ...target, ends: hour + WATCH + 2 },
  ]) {
    const war = dispatch({ ...idle, fronts: warWith(front).fronts });
    assert.deepEqual(war.fleets, idle.fleets);
    assert.deepEqual(war.orbits, []);
  }
});

test('a new incursion can displace a patrol without turning it into a fleet objective', () => {
  const idle = patrols();
  const port = idle.fleets!.Crimson.region;
  const fronts = warWith({ region: port, attacker: 'Lattice', defender: 'Crimson' }).fronts;
  const moved = advance({ ...idle, fronts });
  const patrol = moved.fleets!.Crimson;
  assert.notEqual(patrol.region, port);
  assert.equal(holderOf(moved, patrol.region), 'Crimson');
  assert.equal(patrol.order, 'patrol');
  assert.equal(moved.orbits!.length, 0);
});

test('a retired destination cannot move a fleet into the old route on a restored campaign', () => {
  const first = dispatch({ ...patrols(), fronts: warWith(target).fronts });
  const inbound = first.fleets!.Crimson;
  assert.equal(inbound.route.length, 2);
  const restored = advance({ ...first, fronts: [] });
  assert.equal(restored.fleets!.Crimson.at, inbound.at);
  assert.equal(restored.fleets!.Crimson.front, null);
  assert.equal(restored.fleets!.Crimson.order, 'patrol');
  assert.equal(restored.orbits!.length, 0);
});
