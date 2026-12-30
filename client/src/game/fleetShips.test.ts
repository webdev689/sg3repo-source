import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { Fleet, Fleets } from '../../../shared/war/fleet.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import { liveryOf, patternOf } from '../platform/liveries.ts';
import { levelsOf } from '../platform/vesselModules.ts';
import { validVesselName } from '../platform/vesselName.ts';
import type { Deployment } from './deployment.ts';
import { FleetShips } from './fleetShips.ts';

// As in the deck tests, no material is painted. Inspect the vessels handed to the real hull painter.
const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'data' ? [] : () => pen), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
const { Keel } = await import('../mission/keel/keel.ts');
const { OrbitShips } = await import('./orbitShips.ts');
const { Expedition } = await import('./expedition.ts');
const { KIT, runAt, shellAt } = await import('./shellForTests.ts');

function wing(faction: Fleet['faction'], planet = 'nacre', hull: Fleet['hull'] = [100, 100, 100]): Fleet {
  return {
    faction,
    at: planet,
    region: planet === 'nacre' ? 'nacre/east-pier' : 'tern/cold-harbor',
    front: 40,
    route: [],
    hull,
    order: 'interception',
    council: false,
    since: 40,
    until: 46,
  };
}
const fleets: Fleets = {
  Crimson: wing('Crimson'),
  Jovian: wing('Jovian'),
  Saturnian: wing('Saturnian'),
  Dorset: wing('Dorset'),
};
const watching = (planet: string, navy = fleets) => ({ planet, fleets: navy });
const range = ({ at: point }: Neighbour) => Math.hypot(...point);

test('a disabled hull vanishes, keeps its place after repairs and cannot reveal a future arrival', () => {
  const navy = new FleetShips();
  const fleet = { ...fleets, Crimson: wing('Crimson', 'tern', [73, 0, 6]) };
  const stationed = navy.frame(watching('nacre', fleet), 0, false);
  assert.equal(stationed.length, 9);
  const damaged = navy.frame(watching('tern', fleet), 50, false);
  assert.deepEqual(
    damaged.map(({ vessel }) => vessel),
    ['Crimson Command', 'Crimson Guard 2'],
  );
  const incoming = navy.frame(watching('nacre', fleet), 200, false);
  assert.equal(incoming.length, 9);
  const entering = navy.frame(watching('nacre'), 300, false);
  const passing = navy.frame(watching('nacre'), 2500, false);
  const there = navy.frame(watching('nacre'), 5400, false);
  assert.ok(range(entering[0]!) > range(passing[0]!) && range(passing[0]!) > range(there[0]!));
  assert.equal(there[0]!.id, damaged[0]!.id);
  assert.equal(there[2]!.id, damaged[1]!.id);
  assert.equal(there.length, 12);
  const gone = navy.frame(watching('nacre', fleet), 5500, false);
  assert.equal(gone.length, 11);
  assert.equal(navy.frame(watching('nacre', fleet), 10600, false).length, 9);
  assert.deepEqual(navy.frame(undefined, 10700, false), []);
});

test('the fitted command hull and guards keep their original paint, stamp and spacing from orbit to the field', () => {
  const navy = new FleetShips();
  const view = watching('nacre');
  const bridge = navy.frame(view, 0, true);
  assert.deepEqual(navy.frame(view, 8000, true), bridge, 'steady mode holds still');
  assert.equal(new Set(bridge.map(({ id }) => id)).size, 12);
  const field = navy.frame(view, 9000, true, 1);
  for (const [index, ship] of bridge.entries()) {
    const {
      at: [x, y, z],
      pledge,
      livery,
      vessel,
      modules,
    } = ship;
    assert.equal(ship.capital, index % 3 ? undefined : pledge);
    assert.equal(field[index]!.capital, ship.capital);
    assert.equal(liveryOf(livery).palette, pledge!.toLowerCase());
    assert.equal(patternOf(livery).id, index % 3 ? 'bands' : 'chevron');
    assert.ok(validVesselName(vessel));
    assert.equal(levelsOf(modules)[2], index % 3 ? 1 : 3);
    assert.ok(z < 0 && y > 0);
    assert.equal(field[index]!.vessel, vessel);
    assert.notEqual(field[index]!.id, ship.id);
    assert.ok(range(field[index]!) > range(ship));
    const [across, up, back] = field[index]!.at;
    assert.ok(up > 0);
    assert.ok(Math.abs(Math.atan2(across, -back) - Math.atan2(x, -z) - 1) < 1e-6);
    assert.ok(
      bridge.every(
        (other) => other === ship || Math.abs(Math.atan2(x, -z) - Math.atan2(other.at[0], -other.at[2])) > 0.03,
      ),
    );
  }
  assert.equal(navy.frame(watching('tern'), 9001, true).length, 0);
});

test('a full orbit keeps every player and every active hull without making NPC contacts or commander labels', async (t) => {
  const clock = new HandClock();
  const pilots = Array.from({ length: ORBIT_PLACES - 1 }, (_zero, index) => ({
    place: index + 1,
    name: 'Vessel ' + index,
    livery: 0,
    modules: 0,
    pledge: null,
    crew: [{ account: 'ace' + index, name: 'Pilot ' + index, level: 3 }],
  }));
  const orbit = new OrbitShips({ orbit: () => Promise.resolve({ place: 0, ships: pilots }) }, () => 0, clock);
  const frames: Neighbour[][] = [];
  t.mock.method(Keel, 'around', (ships: readonly Neighbour[]) => {
    frames.push([...ships]);
    return new Set(ships.map(({ id }) => id));
  });
  const deck = () => orbit.frame('', true, false, null, watching('nacre'));
  deck();
  await settled();
  deck();
  const ships = frames.at(-1)!;
  assert.equal(ships.length, ORBIT_PLACES - 1 + 12);
  assert.equal(new Set(ships.map(({ id }) => id)).size, ships.length);
  assert.equal(ships.filter(({ capital }) => capital).length, 4);
  assert.ok(ships.every(({ capital, id }) => !capital || id === 'orbit:' + capital + ':0'));
  assert.equal(orbit.crews().length, pilots.length);
  assert.equal(orbit.names([0, 1.6, -11.8]).length, pilots.length);
  orbit.frame('', true, true, null, watching('nacre'));
  assert.equal(frames.at(-1)!.length, 0);
});

test('the deck follows the flown ship and the mission follows its own planet, including a late orbit change', (t) => {
  const visible: Neighbour[][] = [];
  t.mock.method(Keel, 'around', (ships: readonly Neighbour[]) => {
    visible.push([...ships]);
    return new Set<string>();
  });
  t.mock.method(Keel, 'overhead', (ships: readonly Neighbour[]) => {
    visible.push([...ships]);
    return [];
  });
  const asked: boolean[] = [];
  const war = {
    war: { fleets: { ...fleets, Crimson: wing('Crimson', 'tern') } },
    frame: (watching: boolean) => void asked.push(watching),
  };
  const parts = {
    platform: { menus: () => undefined },
    shell: shellAt('orbit').shell,
    guns: KIT.guns,
    squad: null,
    war,
    company: () => null,
    line: () => undefined,
    chart: { shut: () => undefined, settle: () => undefined },
  };
  const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
  const orbit = new OrbitShips(null, () => 0, new HandClock());
  const profile = { ...runAt('orbit').profile, planet: 'Tern' };
  trip.vessels(orbit, null, profile, false);
  assert.equal(visible.at(-1)!.length, 3);
  trip.route.mission = {
    field: { facing: 1 },
    play: { sent: { at: 'nacre/east-pier' } },
    pen: { overhead: () => undefined },
  } as unknown as Deployment;
  trip.frame(false, 0, []);
  assert.deepEqual(asked, [true]);
  trip.vessels(orbit, null, profile, false);
  assert.equal(visible.at(-1)!.length, 9);
  war.war.fleets = fleets;
  trip.vessels(orbit, null, profile, false);
  assert.equal(visible.at(-1)!.length, 12);
  assert.ok(visible.at(-1)!.every(({ id }) => id.startsWith('high:')));
});

test('a route leaves both skies immediately for new viewers and plays one departure for witnesses', () => {
  const transit = { ...fleets, Crimson: { ...wing('Crimson'), region: 'tern/cold-harbor', route: ['tern'] } };
  for (const facing of [undefined, 0.5]) {
    const navy = new FleetShips();
    assert.equal(navy.frame(watching('nacre'), 0, false, facing).length, 12);
    const outs = watching('nacre', transit);
    const passing = navy.frame(outs, 2400, false, facing);
    assert.equal(passing.length, 12);
    assert.equal(navy.frame(outs, 5001, false, facing).length, 9);
    assert.equal(new FleetShips().frame(outs, 6000, false, facing).length, 9);
    assert.equal(navy.frame(watching('tern', transit), 7000, true, facing).length, 0);
    assert.equal(navy.frame(watching('nacre', transit), 8000, true, facing).length, 9);
  }
});

test('the guards keep flying their own fitted Keels while the command ship is disabled', () => {
  const navy = new FleetShips();
  const transfer = { ...fleets, Saturnian: wing('Saturnian', 'tern', [0, 47, 100]) };
  const guards = navy.frame(watching('tern', transfer), 0, true);
  assert.deepEqual(
    guards.map(({ vessel }) => vessel),
    ['Saturnian Guard 1', 'Saturnian Guard 2'],
  );
  assert.ok(guards.every((ship) => !ship.capital));
  const repaired = navy.frame(watching('tern', { ...transfer, Saturnian: wing('Saturnian', 'tern') }), 500, true);
  assert.equal(repaired[0]!.capital, 'Saturnian');
  assert.deepEqual(repaired.slice(1), guards);
});
