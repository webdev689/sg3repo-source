import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCRIPT, SWEEP } from '../../../generated/messages/ts/flightAgreement.ts';
import {
  CONTROLS_BLASTER,
  CONTROLS_BOOST,
  CONTROLS_FORWARD,
  CONTROLS_GEAR,
  CONTROLS_LIFT,
  CONTROLS_MISSILE,
  CONTROLS_PHASER,
  CONTROLS_PITCH,
  CONTROLS_ROLL,
  CONTROLS_STRAFE,
  CONTROLS_YAW,
  CRAFT_NEXT_GUN,
  CRAFT_QX,
  FLIGHT_LAYOUT,
  FULL_HP,
  LOCK_TICKS,
  MUZZLE_LEFT,
  MUZZLE_RIGHT,
  RACK,
  TARGETS_AT,
  TARGET_FLOATS,
  TARGET_HP,
  WORLD_FLOATS,
} from '../../../generated/messages/ts/flightLayout.ts';
import {
  FlightNotLoaded,
  type Held,
  type World,
  flightFrom,
  loadFlight,
  readBolts,
  readCraft,
  readDrones,
  readHits,
  readMissiles,
  start,
} from './flight.ts';

const built = (name: string): WebAssembly.Module =>
  new WebAssembly.Module(readFileSync(new URL(`../../../generated/wasm/${name}`, import.meta.url)));
const FLIGHT_WASM = built('flight.wasm');

/** The value pinned under `name` in the file both languages' tests read: lines of a name, a space, then the value. */
function pinned(name: string): string {
  const pins = readFileSync(new URL('../../../crates/flight/agreed.txt', import.meta.url), 'utf8');
  const line = pins.split('\n').find((each) => each.startsWith(`${name} `));
  assert.ok(line, `${name} is pinned`);
  return line.slice(name.length + 1);
}

/** FNV-1a 64 over each number's little-endian bits, in order, as the flight's crate takes its fingerprint. */
function fingerprint(numbers: readonly number[]): string {
  const bytes = new DataView(new ArrayBuffer(8));
  let hash = 0xcbf2_9ce4_8422_2325n;
  for (const number of numbers) {
    bytes.setFloat64(0, number, true);
    for (let byte = 0; byte < 8; byte++)
      hash = ((hash ^ BigInt(bytes.getUint8(byte))) * 0x0100_0000_01b3n) & 0xffff_ffff_ffff_ffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

/** The held controls a row's numbers give, from `from` on, as the crate reads them: a flag over a half is held. */
function heldFrom(row: readonly number[], from: number): Held {
  const number = (index: number): number => row[from + index] ?? Number.NaN;
  return {
    forward: number(CONTROLS_FORWARD),
    strafe: number(CONTROLS_STRAFE),
    lift: number(CONTROLS_LIFT),
    yaw: number(CONTROLS_YAW),
    pitch: number(CONTROLS_PITCH),
    roll: number(CONTROLS_ROLL),
    boost: number(CONTROLS_BOOST) > 0.5,
    gear: number(CONTROLS_GEAR) > 0.5,
    blaster: number(CONTROLS_BLASTER) > 0.5,
    missile: number(CONTROLS_MISSILE) > 0.5,
    phaser: number(CONTROLS_PHASER) > 0.5,
  };
}

const STILL: Held = {
  forward: 0,
  strafe: 0,
  lift: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  boost: false,
  gear: true,
  blaster: false,
  missile: false,
  phaser: false,
};

const steps = (flight: ReturnType<typeof flightFrom>, world: World, held: Held, ticks: number): World =>
  Array.from({ length: ticks }).reduce<World>((now) => flight.step(now, held), world);

test('the scripted flight and the sweep through the WebAssembly move to the fingerprint pinned natively', () => {
  const flight = flightFrom(FLIGHT_WASM);
  let world = start();
  const run: number[] = [];
  for (const phase of SCRIPT) {
    const held = heldFrom(phase, 1);
    for (let tick = 0; tick < (phase[0] ?? 0); tick++) {
      world = flight.step(world, held);
      run.push(...world);
    }
  }
  for (const swept of SWEEP)
    run.push(...flight.step(Float64Array.from(swept.slice(0, WORLD_FLOATS)), heldFrom(swept, WORLD_FLOATS)));
  assert.equal(fingerprint(run), pinned('flight.agreement'));
});

test('a flight starts level at the origin, gear down and rack full, with every drone up and nothing in flight', () => {
  const world = start();
  const craft = readCraft(world);
  assert.deepEqual(
    [craft.place, craft.velocity, craft.turn],
    [
      [0, 0, 0],
      [0, 0, 0],
      [1, 0, 0, 0],
    ],
  );
  assert.deepEqual(
    [craft.gear, craft.doors, craft.rack, craft.thrust, craft.jets, craft.beam, craft.gunWait, craft.nextGun],
    [1, 0, RACK, 'none', [], 0, 0, 'left'],
  );
  const drones = readDrones(world);
  assert.equal(drones.length, 6);
  assert.ok(drones.every((drone) => drone.live && drone.hp === FULL_HP && drone.place[1] >= 120));
  assert.deepEqual([readBolts(world), readMissiles(world), readHits(world)], [[], [], []]);
});

test('the craft reads back its thrust, jets, turn and gear as it flies', () => {
  const flight = flightFrom(FLIGHT_WASM);
  const boosting = readCraft(flight.step(start(), { ...STILL, forward: 1, boost: true, strafe: 1 }));
  assert.equal(boosting.thrust, 'high');
  assert.deepEqual(boosting.jets, ['nose_left', 'tail_left']);
  assert.ok(boosting.velocity[0] > 0 && boosting.velocity[1] > 0 && boosting.speed > 0);
  const turned = readCraft(steps(flight, start(), { ...STILL, yaw: 1, gear: false }, 30));
  assert.ok(turned.rates[2] > 0 && turned.turn[3] < 0, 'a yaw right turns about -z');
  assert.ok(turned.gear < 1, 'the gear comes up');
  const retro = readCraft(flight.step(start(), { ...STILL, forward: -1 }));
  assert.deepEqual([retro.thrust, retro.jets], ['none', []], 'only a strafe or a lift fires jets');
});

test('the blasters fire bolts by turns from each muzzle, and a held missile opens the doors and launches', () => {
  const flight = flightFrom(FLIGHT_WASM);
  const firing = { ...STILL, gear: false, blaster: true };
  const first = flight.step(start(), firing);
  assert.deepEqual(
    readBolts(first).map((bolt) => bolt.place),
    [MUZZLE_LEFT],
  );
  assert.deepEqual([readCraft(first).gunWait > 0, readCraft(first).nextGun], [true, 'right']);
  const second = readBolts(steps(flight, first, firing, 7));
  assert.equal(second.length, 2);
  const right = second.find((bolt) => bolt.place[0] > (MUZZLE_RIGHT[0] ?? 0) - 1e-9);
  assert.ok(right && right.velocity[0] < 0, "the right gun's bolt aims in, to meet the left's ahead");
  const aiming = readCraft(steps(flight, start(), { ...STILL, gear: false }, LOCK_TICKS - 1));
  assert.deepEqual([aiming.aim, aiming.aimTicks, aiming.lock], [0, LOCK_TICKS - 1, null], 'aiming at the drone ahead');
  const locked = steps(flight, start(), { ...STILL, gear: false }, LOCK_TICKS);
  assert.equal(readCraft(locked).lock, 0, 'locked onto it');
  const launched = steps(flight, locked, { ...STILL, gear: false, missile: true }, 25);
  const [missile] = readMissiles(launched);
  assert.ok(missile, 'a missile in flight');
  assert.equal(missile.lock, 0, 'going after the lock');
  assert.deepEqual([readCraft(launched).doors, readCraft(launched).rack], [1, RACK - 1]);
});

test('the phaser burns the drone ahead, heats and reads its beam stopped at the drone', () => {
  const flight = flightFrom(FLIGHT_WASM);
  const world = flight.step(start(), { ...STILL, gear: false, phaser: true });
  const craft = readCraft(world);
  assert.ok(craft.beam > 100 && craft.beam < 140 && craft.heat > 0, `the beam reaches ${String(craft.beam)}`);
  assert.deepEqual(
    readHits(world).map((hit) => hit.kind),
    ['burn'],
  );
  assert.ok((readDrones(world)[0]?.hp ?? FULL_HP) < FULL_HP);
});

test('a step leaves the world it was handed as it was, and gives the same answer each time', () => {
  const flight = flightFrom(FLIGHT_WASM);
  const held = { ...STILL, forward: 0.9, strafe: -0.3, yaw: 0.4, blaster: true };
  const world = start();
  const first = flight.step(world, held);
  assert.deepEqual(world, start());
  assert.deepEqual(first, flight.step(world, held));
});

test('a world that is no world is refused, not stepped', () => {
  const flight = flightFrom(FLIGHT_WASM);
  for (const [index, number] of [
    [CRAFT_NEXT_GUN, 7],
    [CRAFT_QX, 0.5],
    [CRAFT_QX, Number.NaN],
    [TARGETS_AT + TARGET_FLOATS + TARGET_HP, FULL_HP + 1],
  ] as const) {
    const broken = start();
    broken[index] = number;
    assert.throws(() => flight.step(broken, STILL), /refused a step, answering 2/, `${String(index)}`);
  }
});

test('a module whose exports are not exactly the flight door is refused at load', () => {
  assert.throws(() => flightFrom(built('walker.wasm')), /exports function walker_step.*lacks function flight_step/);
});

test('a flight that lays its numbers out otherwise than this build is refused at load', () => {
  const moved = [...FLIGHT_LAYOUT.slice(0, -1), 7];
  assert.throws(() => flightFrom(FLIGHT_WASM, moved), /lays its numbers out as 0,1,2,.*9, this build as .*7/);
});

test('a flight that does not download is refused as not loaded, apart from one refused at load', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('not found', { status: 404 })));
  await assert.rejects(loadFlight(), FlightNotLoaded);
});
