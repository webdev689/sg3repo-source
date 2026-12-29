// What is heard for as long as it lasts: every running vehicle's motor and the ground under it, from where the player
// is, and what goes on in the finale's films, whose own moments are told here too, on each film's clock.
import { filmSound, heardBetween, type Ear } from '../mission/scene/filmSound.ts';
import { mountOf, withGear } from '../mission/mount.ts';
import { stageOf } from '../platform/introStage.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';
import type { VehicleState } from '../rules/vehicles.ts';
import { battleBeds } from './battleBeds.ts';
import { airOf, type AirRun } from './airTrack.ts';
import { type JobRun, machines } from './jobTrack.ts';
import { gearBeds, motorLoad } from './motorTrack.ts';
import { pursuitSounds } from './pursuitTrack.ts';
import { strikeBeds } from './strikeTrack.ts';

type Run = Pick<MissionState, 't' | 'step' | 'age' | 'dead' | 'paused' | 'p' | 'vehicles' | 'pursuit' | 'tool'> &
  Parameters<typeof strikeBeds>[0] &
  Parameters<typeof mountOf>[0] &
  AirRun &
  JobRun;

/** Each frame's own motor and ground: how fast its recording runs, idling and flat out, and how fast its tyres' or
 *  tracks' does at 20 m/s. */
const MOTORS: Readonly<
  Record<Exclude<VehicleState['frame'], 'mastiff'>, readonly [idle: number, flat: number, ground: number]>
> = {
  panther: [0.6, 1.16, 1],
  meerkat: [0.4, 0.74, 0.62],
};
/** Heard at half its level this far off, metres, and past HEARD times that not at all. */
const HALF = 20;
const HEARD = 5;

/** A vehicle's motor and what it rolls on, from `ear`; `own` is the one the player rides in. */
export function motorOf(car: VehicleState, ear: Ear, own: boolean, was?: VehicleState, dt = 0): HeldSound[] {
  const [across, ahead] = [car.x - ear.x, ear.z - car.z];
  const far = own ? 0 : Math.hypot(across, ahead);
  if (!car.running || car.wrecked !== null || far > HALF * HEARD) return [];
  const near = 1 / (1 + (far / HALF) ** 2),
    pan = own ? 0 : 0.8 * Math.sin(Math.atan2(across, ahead) - ear.yaw),
    pace = Math.min(1.2, Math.abs(car.speed) / 20);
  if (car.frame === 'mastiff') return gearBeds(car, was, dt, near, pan);
  const [idle, flat, ground] = MOTORS[car.frame];
  // The chase and free drive both report suspension load. Older recordings have just the motor.
  const { roam } = car;
  const pulling = motorLoad(car);
  const rolling = Math.min(1, pace * 1.2 + 0.5 * car.skid);
  const contact = roam?.contact ?? 1;
  const road = roam ? (0.78 + 0.29 * Math.min(1, roam.rough) + 0.12 * car.braking) * contact : 1;
  return [
    {
      id: 'motor' + car.id,
      voice: 'drive.motor',
      gain: near * (roam ? 0.54 + 0.64 * pulling : 0.6 + 0.4 * pulling),
      // Open the intake as drive is taken up, without waiting for the wheels to pick up speed.
      ...(roam && { cut: (710 + 2700 * pulling + 880 * car.rpm) * (0.46 + 0.54 * near) }),
      pan,
      rate: (idle + (flat - idle) * car.rpm) * (roam ? 0.92 + 0.05 * (1 - pulling) : 1),
    },
    {
      id: 'ground' + car.id,
      voice: 'drive.ground',
      gain: near * rolling * road,
      pan,
      rate: ground * (0.55 + 0.45 * pace),
    },
    ...gearBeds(car, was, dt, near, pan),
  ];
}

export class HeldTrack {
  private last: Run | null = null;
  private sounding = false;
  private readonly send: (command: ScoreCommand) => void;

  constructor(send: (command: ScoreCommand) => void) {
    this.send = send;
  }

  follow(run: Run): void {
    const { last } = this;
    if (run.paused) return;
    this.last = run;
    // The tool leaves the hands with the player's life, or with the yard, however hard it was working.
    if (last?.tool && !last.dead && (run.dead || !run.tool)) this.send({ kind: 'fx', voice: 'utility.stop', pan: 0 });
    const film = filmSound(run.step);
    if (film && last?.step === run.step)
      for (const [voice, pan, gain] of heardBetween(film, last.age, run.age))
        this.send({ kind: 'fx', voice, pan, gain });
    const mount = mountOf(run);
    // A mission's air is there whatever becomes of the player.
    const air = airOf(run);
    const stage = stageOf(run.step);
    const played = stage.play ? (run.vehicles ?? []) : [];
    const cars = film?.rolling?.(run) ?? played.map((car) => [car, run.p, car.id === mount?.id] as const);
    const road = stage.mounted && !run.dead && run.pursuit ? pursuitSounds(run, last, this.send) : [];
    // When the panels shake on the wash, steer the ride's existing rattle through the bend.
    const panels = road.find((sound) => sound.voice === 'called.rattle');
    const sounds = run.dead
      ? air
      : [
          ...air,
          ...battleBeds(run),
          ...machines(run),
          ...road,
          ...cars.flatMap(([car, ear, own]) => {
            const was = last?.vehicles?.find(({ id }) => id === car.id);
            const beds = motorOf(withGear(car, run.conquest), ear, own, was, run.t - (last?.t ?? run.t));
            return panels && own ? beds.filter(({ id }) => id !== panels.id) : beds;
          }),
          ...(film?.held?.(run.age) ?? []),
          ...(run.brought ? strikeBeds(run) : []),
        ];
    if (!sounds.length && !this.sounding) return;
    this.sounding = sounds.length > 0;
    this.send({ kind: 'held', sounds });
  }
}
