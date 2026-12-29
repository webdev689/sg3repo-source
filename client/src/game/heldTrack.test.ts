import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { PursuitState, VehicleState } from '../rules/vehicles.ts';
import type { FieldRun } from './menuState.ts';
import { HeldTrack, motorOf } from './heldTrack.ts';
import { runAt } from './shellForTests.ts';

const car = (id: number, fields: Partial<VehicleState> = {}) =>
  ({
    ...{ id, frame: 'panther', x: 0, z: 0, speed: 18, rpm: 0.9, throttle: 0.8, skid: 0 },
    ...{ running: true, wrecked: null, ...fields },
  }) as VehicleState;
const pursuit = { ride: 1 } as PursuitState;

function listener() {
  const said: ScoreCommand[] = [];
  const track = new HeldTrack((command) => said.push(command));
  return (step: FieldRun['step'], fields: Partial<FieldRun>) => {
    said.length = 0;
    track.follow(runAt(step, fields));
    const held = said.find((command) => command.kind === 'held');
    return {
      voices: said.flatMap((command) => (command.kind === 'fx' ? [command.voice] : [])),
      held: held?.kind === 'held' ? held.sounds.map(({ id }) => id) : null,
    };
  };
}

test('a motor is loudest under the player, fades with distance on its own side, and stops with its vehicle', () => {
  const ear = { x: 0, z: 0, yaw: 0 };
  const gain = (sounds: HeldSound[]) => sounds[0]?.gain ?? 0;
  const own = motorOf(car(1), ear, true),
    right = motorOf(car(2, { x: 20 }), ear, false);
  assert.ok(gain(own) > gain(right) && gain(right) > gain(motorOf(car(2, { x: 40 }), ear, false)));
  assert.ok(right[0]!.pan > 0.7 && motorOf(car(2, { x: -20 }), ear, false)[0]!.pan < -0.7);
  for (const quiet of [{ running: false }, { wrecked: 4 }, { x: 101 }])
    assert.deepEqual(motorOf(car(2, quiet), ear, false), []);
  const [tank, truck] = [motorOf(car(2, { frame: 'meerkat' }), ear, true), own];
  assert.ok(tank[0]!.rate < truck[0]!.rate, 'the tank runs lower');
});

test('the road is heard while it is driven, held through a pause, and ends with one last word', () => {
  const hear = listener();
  const vehicles = [car(1), car(2, { z: 30 })];
  assert.deepEqual(hear('chase', { vehicles, pursuit }).held, ['motor1', 'ground1', 'motor2', 'ground2']);
  assert.equal(hear('chase', { vehicles, pursuit, paused: true }).held, null);
  assert.deepEqual(hear('chase', { vehicles, pursuit, dead: true }).held, []);
  assert.equal(hear('chase', { vehicles, pursuit, dead: true }).held, null);
  assert.equal(hear('create', { vehicles, pursuit }).held, null, 'nothing drives aboard the vessel');
});

test('the drive out is heard from inside the Panther, then from where the camera stands, then from inside again', () => {
  const hear = listener();
  const panther = car(1);
  const drive = (age: number, onRoad = false) =>
    hear('depart', { age, vehicles: [panther], ...(onRoad && { pursuit: { ride: 1, pace: 18.5 } as PursuitState }) });
  assert.deepEqual(drive(1).held, ['motor1', 'ground1'], 'its motor runs from the first');
  assert.deepEqual(drive(6.7).voices.slice(-2), ['ram', 'wireSnap']);
  for (const [age, onRoad] of [
    [5, false],
    [9, true],
    [12.5, true],
  ] as const)
    assert.deepEqual(drive(age, onRoad).held, ['motor1', 'ground1'], `${age}`);
});

test('the film plays each of its moments once and leaves the wrecks behind it silent', () => {
  const hear = listener();
  const film = (age: number) => hear('axis', { age, vehicles: [car(1, { speed: 9 }), car(8)], pursuit });
  assert.deepEqual(film(0).held, ['motor1', 'ground1', 'ribs']);
  assert.deepEqual(film(3).voices, []);
  assert.deepEqual(film(3.2).voices, ['drive.brake']);
  assert.deepEqual(film(3.3).voices, []);
  assert.ok(!film(12).held?.includes('motor1'));
  assert.ok(film(26).held?.includes('deep'));
});

test('the gunner hears the surface the ride is on, a single landing and the repair as it starts', () => {
  const hear = listener();
  const tick = (t: number, distance: number, fields: Partial<PursuitState> = {}) =>
    hear('chase', { t, vehicles: [car(1, { z: -1400 - distance })], pursuit: { ...pursuit, ...fields } });
  assert.deepEqual(tick(5, 220).held, ['motor1', 'ground1']);
  const dry = tick(20, 835).held!;
  assert.ok(dry.includes('gravel') && dry.includes('rattle1') && !dry.includes('spray'));
  tick(24, 897);
  const landed = { landing: 24.04, repairing: true };
  assert.deepEqual(tick(24.07, 898, landed).voices, ['doorHit2', 'looseGlass', 'repair']);
  assert.deepEqual(tick(24.14, 899, landed).voices, []);
  const wet = tick(28, 990).held!;
  assert.ok(wet.includes('spray') && wet.includes('wake'));
  assert.deepEqual(tick(32, 1100).held, dry);
  assert.deepEqual(tick(80, 2320).held, ['motor1', 'ground1']);
});

test('the live suspension drives one rattle, cuts spray in the air and falls still at park', () => {
  const heard: HeldSound[][] = [];
  const track = new HeldTrack((command) => {
    if (command.kind === 'held') heard.push([...command.sounds]);
  });
  const drive = (step: 'chase' | 'axis', contact: number) => {
    const ride = car(1, {
      z: -2390,
      slip: 2,
      skid: 0.7,
      roll: 0.08,
      yawRate: 0.45,
      braking: 0,
      roam: {
        contact,
        rough: 0.82,
        traverse: 1,
        grade: [0, 0],
        sides: [0, 0, 0, 0],
        arms: 'roof',
        by: 0,
        crew: 3,
        dirt: 0,
        service: 0,
        side: 0,
        shows: 0,
        springs: [0, 0, 0, 0],
        hand: false,
        tumbles: false,
        tipped: false,
      },
    });
    track.follow(runAt(step, { age: 6, vehicles: [ride], pursuit }));
    return heard.at(-1)!;
  };
  const wet = drive('chase', 1);
  const panels = wet.filter(({ voice }) => voice === 'called.rattle');
  assert.equal(panels.length, 1);
  assert.ok(panels[0]!.pan < 0);
  const air = drive('chase', 0);
  for (const key of ['ground1', 'rattle1', 'gravel', 'spray', 'wake']) {
    assert.ok(wet.find(({ id }) => id === key)!.gain > 0);
    assert.equal(air.find(({ id }) => id === key)!.gain, 0);
  }
  const parked = drive('axis', 1);
  assert.ok(parked.some(({ id }) => id === 'motor1'));
  assert.equal(parked.find(({ id }) => id === 'ground1')!.gain, 0);
  assert.ok(!parked.some(({ voice }) => voice === 'called.servo' || voice === 'called.rattle'));
});

test('water passes the gunner on opposite sides and the strain in the Panther carries across the film cut', () => {
  const said: ScoreCommand[] = [];
  const track = new HeldTrack((command) => said.push(command));
  const vehicles = [car(1, { z: -2920, yaw: 0 })];
  const now = (step: 'tank' | 'axis' | 'operation', yaw: number) => {
    const run = runAt(step, { age: 0, vehicles, pursuit: { ...pursuit, omen: 1 } });
    track.follow({ ...run, p: { ...run.p, yaw } });
    const cmd = said.at(-1)!;
    assert.equal(cmd.kind, 'held');
    return Object.fromEntries(cmd.sounds.map((sound) => [sound.id, sound]));
  };
  const forward = now('tank', 0),
    back = now('tank', Math.PI);
  assert.ok(forward.spray!.pan * back.spray!.pan < 0 && forward.wake!.pan * forward.spray!.pan < 0);
  const film = now('axis', 0);
  assert.equal(film.ribs!.voice, forward.ribs!.voice);
  assert.equal(film.ribs!.gain, forward.ribs!.gain);
  assert.equal(film.spray, undefined);
  assert.equal(now('operation', 0).ribs, undefined);
});

test('the tool falls silent with the player or as it leaves their hands', () => {
  const hear = listener();
  assert.deepEqual(hear('repair', { tool: true }).voices, []);
  assert.deepEqual(hear('repair', { tool: true, dead: true }).voices, ['utility.stop']);
  assert.deepEqual(hear('repair', { tool: true, dead: true }).voices, []);
  assert.deepEqual(hear('repair', { tool: true }).voices, []);
  assert.deepEqual(hear('chase', { vehicles: [car(1)], pursuit }).voices, ['utility.stop']);
});
