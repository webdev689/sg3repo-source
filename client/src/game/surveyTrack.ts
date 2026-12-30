// Listen from the survey camera, including its four reduced-motion holds.
// The simulation advances the same actors and flashes the picture draws.
import { airframe, breachArc, convoyAt, groundBurst } from '../mission/field/conflictClock.ts';
import { combatant, fronts } from '../mission/field/fronts.ts';
import { survey, surveyTime } from '../mission/field/survey.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { SurveyCue } from '../platform/soundSaid.ts';
import type { MissionState } from '../rules/mission.ts';

type Sender = (command: Extract<ScoreCommand, { kind: 'survey' }>) => void;
type Source = { x: number; y?: number; z: number };

export class SurveyTrack {
  private last = -1;
  private moving = false;
  private readonly send: Sender;

  constructor(send: Sender) {
    this.send = send;
  }

  follow(run: Pick<MissionState, 'step' | 'age' | 'paused'>, steady: boolean): void {
    if (run.step !== 'survey') {
      this.last = -1;
      this.moving = false;
      return;
    }
    const t = run.age;
    // At most 20 updates per second. A seek joins moving sources but never replays the missed barrage.
    if (run.paused || (t >= this.last && t - this.last < 0.049)) return;
    const span = this.last < 0 || t < this.last ? 1 / 60 : Math.min(t - this.last, 0.09);
    this.last = t;
    const camera = survey(surveyTime(t, steady));
    const cues: SurveyCue[] = [];
    const hear = (id: SurveyCue['id'], point: Source, level: number, range: number, rate: number, age?: number) => {
      const deltaX = point.x - camera.x;
      const deltaZ = point.z - camera.z;
      const distance = Math.hypot(deltaX, (point.y ?? 1) - camera.y, deltaZ);
      const pan = 0.78 * Math.sin(Math.atan2(deltaX, -deltaZ) - camera.yaw);
      const gain = level / (1 + (distance / range) ** 2);
      if (gain < 0.025 && age === undefined) return;
      cues.push({ id, gain, pan, rate, ...(age !== undefined && { offset: age * rate }) });
    };

    // The last close escort passes just overhead. Listen to the middle Panther's
    // motor and road as the camera overtakes the formation and turns to the wreck.
    if (t >= 1.6 && t < 7.6) hear('orbit.convoy', airframe(t, 12), 0.63, 49, 0.88, t - 1.6);
    if (t >= 7.8 && t < 13.15) {
      const truck = convoyAt(t, 1);
      hear('panther.drive', truck, 0.41, 24, 0.75, t - 7.8);
      hear('panther.tyres', truck, 0.25, 23, 0.82, t - 7.8);
    }

    // The close front is Crimson and Dorset. Each shot comes from the same
    // muzzle exposure as its tracer. The flats bed carries the distant fronts.
    const fresh = (age: number) => age >= 0 && age < span - 1e-7;
    const line = fronts[0];
    for (let i = 0; i < line.units; i++) {
      const soldier = combatant(line, i, t);
      if (fresh(soldier.shot))
        hear(soldier.team === 0 ? 'orbit.plasma' : 'orbit.auto', soldier, 0.24, 32, 0.94 + (i % 5) * 0.024);
    }
    for (let j = 0; j < 3; j++) {
      const flash = groundBurst(t, 0, j);
      if (fresh(flash.age)) hear('orbit.blast', flash, 0.45, 58, 0.83 + j * 0.065);
    }
    if (fresh(breachArc.age(t))) hear('hull.wireSnap', breachArc, 0.43, 19, 0.91);
    // One last empty update fades a moving take even on a jump past its end.
    if (cues.length || this.moving) this.send({ kind: 'survey', cues });
    this.moving = cues.some((cue) => cue.offset !== undefined);
  }
}
