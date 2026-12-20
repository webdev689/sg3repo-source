import type { ScoreCommand } from '../platform/messages.ts';
import { pantherClock, pantherLine, passSpan, siegeSpan } from '../platform/panthers.ts';
import type { MissionState } from '../rules/mission.ts';

type Sender = (cue: Extract<ScoreCommand, { kind: 'panthers' }>) => void;
type Listener = Pick<MissionState, 'step' | 'age' | 'dead' | 'paused' | 'p'>;

// One continuous encounter clock, including the part of the pass after
// the last engine dies. Join at the current gear or the current salvo.
export class PantherTrack {
  private last = -1;
  private rear = false;
  private readonly send: Sender;

  constructor(send: Sender) {
    this.send = send;
  }

  follow(run: Listener): void {
    const lead = pantherLine[0];
    const age = pantherClock(run.step, run.age);
    if (run.dead || age < lead.start || age >= siegeSpan + passSpan) {
      if (this.last >= 0) this.send({ kind: 'panthers', offset: null, pan: 0 });
      this.last = -1;
      this.rear = false;
      return;
    }
    // Deliver the launch tick even if a motor update went out just before it.
    const launch = this.last < siegeSpan && age >= siegeSpan;
    if (run.paused || (!launch && age >= this.last && age - this.last < 0.075)) return;
    const { x, z, yaw } = run.p;
    const bearing = Math.atan2(lead.x - x, z - lead.z) - yaw;
    // Hysteresis at broadside keeps small aim adjustments from flipping the stereo field.
    const facing = Math.cos(bearing);
    if (Math.abs(facing) > 0.13) this.rear = facing < 0;
    this.last = age;
    this.send({
      kind: 'panthers',
      offset: age - lead.start,
      pan: 0.76 * Math.sin(bearing),
      ...(this.rear && { rear: true }),
    });
  }
}
