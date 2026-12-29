import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { RoamState, VehicleState } from '../rules/vehicles.ts';
import { SHOE_PITCH } from '../mission/field/meerkatMotion.ts';
import { StrikeTrack } from './strikeTrack.ts';
import { motorOf } from './heldTrack.ts';
import { gearBeds, motorsHeard, type MotorRun } from './motorTrack.ts';

const dt = 1 / 60;
const ear = { x: 0, z: 0, yaw: 0 };
const from = () => ({ pan: 0, far: 0 });

function car(
  frame: 'panther' | 'meerkat',
  gear: Partial<RoamState> = {},
  state: Partial<VehicleState> = {},
): VehicleState {
  const wheels = frame === 'panther' ? 4 : 10;
  const roam: RoamState = {
    arms: frame === 'panther' ? 'roof' : 'cannon',
    by: 0,
    crew: 1,
    sides: [0, 0, 0, 0],
    dirt: 0,
    service: 0,
    side: 0,
    shows: 0,
    contact: 1,
    springs: Array<number>(wheels).fill(0),
    down: (1 << wheels) - 1,
    grade: [0, 0],
    rough: 0,
    traverse: 0,
    hand: false,
    tumbles: false,
    tipped: false,
    ...gear,
  };
  return {
    id: 1,
    frame,
    side: null,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 80,
    full: 80,
    running: true,
    speed: 0,
    slip: 0,
    yawRate: 0,
    steer: 0,
    throttle: 0,
    braking: 0,
    gear: 1,
    rpm: 0.5,
    pitch: 0,
    roll: 0,
    skid: 0,
    left: 0,
    right: 0,
    turret: { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: null },
    struck: null,
    wrecked: null,
    roam,
    ...state,
  };
}

test('a loaded Panther opens up before rpm changes and the road goes quiet in flight', () => {
  const moving = { speed: 12, throttle: 0.9 };
  const cruise = car('panther', {}, moving);
  const pull = car('panther', { felt: [7, 0], rough: 0.6 }, moving);
  const air = car('panther', { contact: 0, down: 0 }, moving);
  const [was, now, up] = [cruise, pull, air].map((hull) => motorOf(hull, ear, true, cruise, dt));
  assert.ok(now![0]!.gain > was![0]!.gain && now![0]!.cut! > was![0]!.cut!);
  assert.ok(now![1]!.gain > was![1]!.gain);
  assert.ok(now!.find((sound) => sound.voice === 'called.rattle'));
  assert.ok(up![0]!.gain > 0 && up![0]!.gain < was![0]!.gain);
  assert.equal(up![1]!.gain, 0);
  assert.equal(up!.length, 2);
});

test('a pivot drives each Meerkat belt at its own pace, on grounded wheels only, and vents once at rest', () => {
  const was = car('meerkat');
  const motion = { left: -12 * SHOE_PITCH * dt, right: 24 * SHOE_PITCH * dt, yawRate: -1.3 };
  const turning = car('meerkat', {}, motion);
  const sounds = gearBeds(turning, was, dt, 1, 0);
  const belt = sounds.filter(({ voice }) => voice === 'called.belt');
  assert.equal(belt.length, 2);
  assert.ok(belt[0]!.pan < 0 && belt[1]!.pan > 0);
  assert.ok(Math.abs(belt[0]!.rate - 0.5) < 1e-6 && Math.abs(belt[1]!.rate - 1) < 1e-6);
  assert.ok(sounds.some(({ id }) => id === 'pump1'));
  const right = car('meerkat', { down: 0b1010101010, contact: 0.5 }, motion);
  assert.deepEqual(
    gearBeds(right, was, dt, 1, 0)
      .filter((sound) => sound.voice === 'called.belt')
      .map((sound) => sound.id),
    ['beltright1'],
  );
  for (const state of [{ contact: 0 }, { tipped: true }, { tumbles: true }])
    assert.ok(!gearBeds(car('meerkat', state, motion), was, dt, 1, 0).some((sound) => sound.voice === 'called.belt'));
  assert.ok(!gearBeds(turning, was, 4, 1, 0).some((sound) => sound.voice === 'called.belt'));
  const worked = new Set<number>();
  const follow = (now: VehicleState, last: VehicleState) =>
    motorsHeard({ t: dt, vehicles: [now] }, { t: 0, vehicles: [last] }, [], from, worked);
  assert.deepEqual(follow(turning, was), []);
  assert.deepEqual(
    follow(was, turning).map((sound) => sound.voice),
    ['called.lift'],
  );
  assert.deepEqual(follow(was, was), []);
});

test('two wheels hit their bump rubbers together, including on a Conquest hull, with no repeated hit', () => {
  const base = car('panther');
  const jolted = car('panther', { springs: [0.094, 0.095, 0, 0] });
  const crew = (vehicle: VehicleState, t: number): MotorRun => {
    const { roam, ...hull } = vehicle;
    const conquest = { armour: { crews: [{ id: 1, gear: roam }], falls: [] } } as unknown as NonNullable<
      MotorRun['conquest']
    >;
    return { t, vehicles: [hull], conquest };
  };
  const hear = (was: VehicleState, elapsed = dt) =>
    motorsHeard(crew(jolted, elapsed), crew(was, 0), [], from, new Set()).map((sound) => sound.voice);
  assert.deepEqual(hear(base), ['called.land']);
  assert.deepEqual(hear(jolted), []);
  assert.deepEqual(hear(car('panther', { contact: 0 })), []);
  assert.deepEqual(hear(base, 0.4), []);
});

test('a Meerkat hitting its stops during recoil still closes its breech exactly once', () => {
  const was = car('meerkat');
  const compressed = { springs: Array<number>(10).fill(0.096) };
  const fired = { turret: { ...was.turret, fired: dt } };
  const tank = car('meerkat', compressed, fired);
  const other = car('meerkat', {}, { id: 2 });
  const settling = new Map<number, number>();
  const hit = (t: number, vehicles: VehicleState[], before: VehicleState[]) =>
    motorsHeard({ t, vehicles }, { t: t - dt, vehicles: before }, [], from, new Set(), settling);
  const sounds = hit(dt, [tank, other], [was, other]);
  assert.deepEqual(
    sounds.map(({ voice, after }) => [voice, after ?? 0]),
    [
      ['called.breech', 0.42],
      ['called.shut', 1.72],
      ['called.land', 0],
    ],
  );
  const level = car('meerkat', {}, fired);
  hit(2 * dt, [level, other], [tank, other]);
  const next = hit(3 * dt, [tank, car('meerkat', compressed, { id: 2 })], [level, other]);
  assert.deepEqual(
    next.map(({ voice }) => voice),
    ['called.land'],
    'only the other tank makes a new impact',
  );
  assert.equal(next[0]?.gap, 0, 'a different hull cannot silence this impact in the mixer');
});

test('a fast Panther stop skids once, then a hard collision has a delayed body hit over its onset', () => {
  const drive = car('panther', {}, { speed: 12 });
  const brake = { ...drive, braking: 0.9 };
  const play = (was: VehicleState, size: number, vehicle = 1) => {
    const event = { kind: 'ordnance', what: 'bump', x: 0, z: 0, size, vehicle } as MissionEvent;
    return motorsHeard({ t: dt, vehicles: [brake] }, { t: 0, vehicles: [was] }, [event], from, new Set());
  };
  const hard = play(drive, 12);
  assert.deepEqual(
    hard.map((sound) => sound.voice),
    ['drive.brake', 'called.knock', 'called.land'],
  );
  assert.deepEqual(
    play(brake, 12, 9).map((sound) => sound.voice),
    ['called.knock'],
  );
  assert.equal(hard[1]!.after, undefined);
  assert.ok(hard[2]!.after! > 0);
  assert.deepEqual(
    play(brake, 1).map((sound) => sound.voice),
    ['called.knock'],
  );
});

function touch(what: string, vehicle?: number): MissionEvent {
  return {
    kind: 'ordnance',
    what,
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dy: 1,
    dz: 0,
    on: 'soil',
    size: 9,
    born: dt,
    ...(vehicle !== undefined && { vehicle }),
  };
}

test('a boosted walker silences only its own generic landing, even if it moves or another hull is nearby', () => {
  const walker = car('panther', { jet: 3, impact: 0.7, arms: 'machine' }, { frame: 'mastiff', id: 8 });
  const tank = car('meerkat');
  const hear = (vehicle?: number, x = 0) => {
    const vehicles = [tank, { ...walker, x }];
    return motorsHeard({ t: dt, vehicles }, { t: 0, vehicles }, [touch('landed', vehicle)], from, new Set()).map(
      ({ voice }) => voice,
    );
  };
  assert.deepEqual(hear(tank.id), ['called.land']);
  assert.deepEqual(hear(), ['called.land'], 'a drop frame still lands');
  assert.deepEqual(hear(walker.id, 4), []);
});

test('a landing survives another hull striking steel and absorbs only its own compression while settling', () => {
  const said: StrikeSound[] = [];
  const track = new StrikeTrack((command) => {
    if (command.kind === 'strike' && command.sound && command.sound !== 'prepare') said.push(command.sound);
  });
  const tick = (t: number, vehicles: VehicleState[], events: MissionEvent[] = []) => {
    said.length = 0;
    const run = { t, vehicles, p: ear, brought: [], works: [] } as unknown as Parameters<typeof track.heard>[0];
    track.heard(run, events);
    return said.map(({ voice }) => voice);
  };
  const truck = car('panther');
  const other = car('panther', {}, { id: 2, x: 4 });
  const shock = (hull: VehicleState) => ({ ...hull, roam: { ...hull.roam!, springs: [0.1, 0.1, 0, 0] } });
  tick(0, [car('panther', { contact: 0, down: 0 }), other]);
  assert.deepEqual(tick(dt, [truck, other], [touch('bump', other.id), touch('landed', truck.id)]), [
    'called.knock',
    'called.land',
    'called.land',
  ]);
  assert.equal(said[2]?.gap, 0, 'a preceding collision must not lock out a real landing in the mixer');
  assert.deepEqual(tick(2 * dt, [shock(truck), shock(other)]), ['called.land']);
  assert.equal(said[0]?.far, 4, 'the other vehicle still makes a road knock');
  tick(0.25, [truck, other]);
  assert.deepEqual(tick(0.25 + dt, [shock(truck), other]), ['called.land']);
  assert.deepEqual(tick(0.25 + 2 * dt, [truck, other], [touch('bump', truck.id), touch('landed', truck.id)]), [
    'called.knock',
    'called.land',
  ]);
});

test('removing an engine clears its pending lift', () => {
  const worked = new Set([1]);
  const vehicles = [car('meerkat')];
  motorsHeard({ t: dt, vehicles: [] }, { t: 0, vehicles }, [], from, worked);
  assert.equal(worked.size, 0);
});

test('an unarmed Panther has no traverse motor and a wreck has no drives', () => {
  const roof = car('panther', { traverse: 0.91 });
  const rack = car('panther', { arms: 'rack', traverse: 0.91 });
  const heard = (hull: VehicleState) => gearBeds(hull, roof, dt, 1, 0).map(({ voice }) => voice);
  assert.ok(heard(roof).includes('called.servo'));
  assert.ok(!heard(rack).includes('called.servo'));
  assert.ok(!heard({ ...roof, running: false }).includes('called.servo'));
  assert.deepEqual(heard({ ...roof, wrecked: 0 }), []);
});

test('an army crew cycles only the fitted breech, even without a commander loadout', () => {
  const cycle = (arms: RoamState['arms']) => {
    const heard: StrikeSound[] = [];
    const track = new StrikeTrack((command) => {
      if (command.kind === 'strike' && typeof command.sound === 'object' && command.sound) heard.push(command.sound);
    });
    const { roam, ...hull } = car('meerkat', { arms });
    const tick = (t: number, fired: number | null) => {
      const conquest = { t, armour: { crews: [{ id: hull.id, gear: roam }], falls: [], shells: [] } };
      const vehicles = [{ ...hull, turret: { ...hull.turret, fired } }];
      track.heard({ t, conquest, vehicles, p: ear } as unknown as Parameters<typeof track.heard>[0], []);
    };
    tick(0, null);
    tick(dt, dt);
    tick(dt * 2, dt);
    return heard.map(({ voice }) => voice);
  };
  assert.deepEqual(cycle('cannon'), ['called.breech', 'called.shut']);
  assert.deepEqual(cycle('launcher'), []);
  assert.deepEqual(cycle('auto'), []);
});

test('late siege updates skip spent strokes and each new brace sounds once', () => {
  const walker = car('panther', { arms: 'siege', crew: 0 }, { frame: 'mastiff' });
  const firing = { ...walker, roam: { ...walker.roam!, braced: true }, turret: { ...walker.turret, fired: 0 } };
  const heard = motorsHeard({ t: 0.6, vehicles: [firing] }, { t: 0.59, vehicles: [walker] }, [], from, new Set());
  assert.deepEqual(
    heard.map(({ voice }) => voice),
    ['mastiff.lock', 'called.shut'],
  );
  assert.ok(Math.abs(heard[1]!.after! - 1.42) < 1e-5);
});
