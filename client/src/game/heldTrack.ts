// What is heard for as long as it lasts: every running vehicle's motor and the ground under it, from where the player
// is, and in the Axis's film the ring and the Axis, whose own moments are told here too, on the film's clock.
import { axisHeld, axisMoments, axisSteps, rolledTo } from '../mission/scene/axisSound.ts';
import { mountOf } from '../mission/mount.ts';
import { stageOf } from '../platform/introStage.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';
import type { VehicleState } from '../rules/vehicles.ts';
import { gearBeds } from './motorTrack.ts';
import { strikeBeds } from './strikeTrack.ts';

type Run = Pick<MissionState, 't' | 'step' | 'age' | 'dead' | 'paused' | 'p' | 'vehicles' | 'pursuit' | 'tool'> &
  Parameters<typeof strikeBeds>[0] &
  Parameters<typeof mountOf>[0];
type Ear = Readonly<Record<'x' | 'z' | 'yaw', number>>;

/** Each frame's own motor and ground: how fast its recording runs, idling and flat out, and how fast its tyres' or
 *  tracks' does at 20 m/s. */
const MOTORS: Readonly<Record<VehicleState['frame'], readonly [idle: number, flat: number, ground: number]>> = {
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
  const [idle, flat, ground] = MOTORS[car.frame];
  const near = 1 / (1 + (far / HALF) ** 2),
    pan = own ? 0 : 0.8 * Math.sin(Math.atan2(across, ahead) - ear.yaw),
    pace = Math.min(1.2, Math.abs(car.speed) / 20);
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
    const chase = run.pursuit;
    const stage = stageOf(run.step),
      film = !!chase && !!stage.film;
    if (film && last?.step === run.step)
      for (const [voice, pan, gain] of [...axisMoments(last.age, run.age), ...axisSteps(last.age, run.age)])
        this.send({ kind: 'fx', voice, pan, gain });
    const cars = film
      ? (run.vehicles ?? []).filter((car) => car.id === chase.ride).map((ride) => rolledTo(ride, run.age))
      : stage.play
        ? (run.vehicles ?? [])
        : [];
    const sounds = run.dead
      ? []
      : [
          ...cars.flatMap((car) => {
            const was = last?.vehicles?.find(({ id }) => id === car.id);
            return motorOf(car, run.p, car.id === mountOf(run)?.id, was, run.t - (last?.t ?? run.t));
          }),
          ...(film ? axisHeld(run.age) : []),
          ...(run.brought ? strikeBeds(run) : []),
        ];
    if (!sounds.length && !this.sounding) return;
    this.sounding = sounds.length > 0;
    this.send({ kind: 'held', sounds });
  }
}
