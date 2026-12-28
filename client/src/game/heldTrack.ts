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
import { gearBeds } from './motorTrack.ts';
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
  return [
    {
      id: 'motor' + car.id,
      voice: 'drive.motor',
      gain: near * (0.6 + 0.4 * Math.abs(car.throttle)),
      pan,
      rate: idle + (flat - idle) * car.rpm,
    },
    {
      id: 'ground' + car.id,
      voice: 'drive.ground',
      gain: near * Math.min(1, pace * 1.2 + 0.5 * car.skid),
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
    const played = stageOf(run.step).play ? (run.vehicles ?? []) : [];
    const cars = film?.rolling?.(run) ?? played.map((car) => [car, run.p, car.id === mount?.id] as const);
    const sounds = run.dead
      ? air
      : [
          ...air,
          ...battleBeds(run),
          ...machines(run),
          ...cars.flatMap(([car, ear, own]) => {
            const was = last?.vehicles?.find(({ id }) => id === car.id);
            return motorOf(withGear(car, run.conquest), ear, own, was, run.t - (last?.t ?? run.t));
          }),
          ...(film?.held?.(run.age) ?? []),
          ...(run.brought ? strikeBeds(run) : []),
        ];
    if (!sounds.length && !this.sounding) return;
    this.sounding = sounds.length > 0;
    this.send({ kind: 'held', sounds });
  }
}
