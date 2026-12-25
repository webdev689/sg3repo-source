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
  assert.deepEqual(film(0).held, ['motor1', 'ground1']);
  assert.deepEqual(film(3).voices, []);
  assert.deepEqual(film(3.2).voices, ['drive.brake']);
  assert.deepEqual(film(3.3).voices, []);
  assert.ok(!film(12).held?.includes('motor1'));
  assert.ok(film(26).held?.includes('deep'));
});

test('the tool falls silent with the player or as it leaves their hands', () => {
  const hear = listener();
  assert.deepEqual(hear('repair', { tool: true }).voices, []);
  assert.deepEqual(hear('repair', { tool: true, dead: true }).voices, ['utility.stop']);
  assert.deepEqual(hear('repair', { tool: true, dead: true }).voices, []);
  assert.deepEqual(hear('repair', { tool: true }).voices, []);
  assert.deepEqual(hear('chase', { vehicles: [car(1)], pursuit }).voices, ['utility.stop']);
});
