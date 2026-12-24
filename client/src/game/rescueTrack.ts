import type { ScoreCommand } from '../platform/messages.ts';
import type { RescueSound } from '../platform/soundSaid.ts';
import type { MissionState } from '../rules/mission.ts';
import { bay } from '../mission/recovery.ts';

type Sender = (cue: Extract<ScoreCommand, { kind: 'rescue' }>) => void;
type Listener = Pick<MissionState, 'step' | 'dead' | 'paused' | 'rescue'> & {
  readonly p: Pick<MissionState['p'], 'x' | 'z' | 'yaw'>;
};

// The sparking wall stays behind when the player turns with Hale. His breath
// and the strain of his harness travel with the player until he's put down.
export class RescueTrack {
  private last: RescueSound | null = null;
  private readonly send: Sender;

  constructor(send: Sender) {
    this.send = send;
  }

  follow({ step, dead, paused, rescue, p }: Listener): void {
    if (step !== 'search' || dead || !rescue || rescue.phase === 'done') {
      if (this.last) this.send({ kind: 'rescue', cue: null });
      this.last = null;
      return;
    }
    const { phase, age } = rescue;
    const prev = this.last;
    if (paused || (phase === prev?.phase && age >= prev.age && age - prev.age < 0.067)) return;
    const locate = (x: number, z: number) => {
      const distance = Math.hypot(x - p.x, z - p.z);
      const bearing = Math.atan2(x - p.x, p.z - z) - p.yaw;
      return {
        pan: 0.77 * Math.sin(bearing) * Math.min(1, distance),
        gain: 1 / Math.sqrt(1 + distance * distance * 0.11),
      };
    };
    const wire = locate(1.8, 426.35);
    const body =
      phase === 'find'
        ? locate(bay.fallen.x, bay.fallen.z)
        : phase === 'aid' || phase === 'revive'
          ? locate(bay.safe.x, bay.safe.z)
          : { pan: -0.12, gain: 1 };
    this.last = { phase, age, wire, body };
    this.send({ kind: 'rescue', cue: this.last });
  }
}
