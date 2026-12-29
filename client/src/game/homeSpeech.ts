import { voiceSeed } from './courtResidents.ts';
// Sol Court and the story use the same one-voice player. Only the baked local cast
// has a script. No alias, input event or network message is turned into speech.
import type { Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';

type Command = Extract<ScoreCommand, { kind: 'blurb' | 'blurbMove' }>;
interface Resident {
  readonly person: Person;
  /** Keep the turn alive across a pause or closed door, even if its voice has to stop. */
  readonly muffled?: boolean;
  readonly pose: { x: number; z: number; action: string };
}
interface Voice {
  readonly person: Person;
  readonly text: string;
  gain: number;
  pan: number;
}

export class CourtSpeech {
  private readonly send: (command: Command) => void;
  // A departing recruit can disappear between two frames of another person's turn.
  private heard = new WeakSet<Person>();
  private current: Voice | null = null;
  private direct = false;
  private end = 0;
  private quietUntil = 0;
  private moved = 0;

  constructor(send: (command: Command) => void) {
    this.send = send;
  }

  private silence(): void {
    if (this.current) this.send({ kind: 'blurb', line: null, offset: 0 });
    this.displaced();
  }

  /** A new foreground voice already replaced this one. Don't send a stop to its channel. */
  displaced(): void {
    this.current = null;
    this.direct = false;
  }

  /** A transfer, disconnect or fresh visit ends both the line and the local turn history. */
  stop(): void {
    this.silence();
    this.heard = new WeakSet();
    this.quietUntil = 0;
  }

  private say(voice: Voice, direct: boolean, t: number): void {
    const { person, text, gain, pan } = voice;
    const duration = Math.min(direct ? 10 : 2.15, Math.max(0.55, text.length * 0.063));
    this.current = voice;
    this.direct = direct;
    this.end = t + duration;
    this.moved = t;
    this.send({
      kind: 'blurb',
      line: { speaker: voiceSeed(person), text, duration, channel: 'near' },
      offset: 0,
      gain,
      pan,
    });
  }

  follow(
    people: readonly Resident[],
    player: { x: number; z: number; yaw: number },
    t: number,
    talking?: Person,
    text = '',
  ): void {
    // A caption owns the channel until closed, even when its audio has finished.
    if (talking && text) {
      if (!this.direct || this.current?.person !== talking || this.current.text !== text)
        this.say({ person: talking, text, gain: 0.62, pan: 0 }, true, t);
    } else if (this.direct) {
      this.silence();
      this.quietUntil = t + 0.32;
    }
    const muted = this.direct || t < this.quietUntil;
    if (!muted && t >= this.end) this.current = null;
    let best: Voice | undefined;
    let nearest = 10;
    let following = false;
    for (const { person, pose, muffled } of people) {
      // The court records talk poses without the original pair cues. Use this resident's
      // authored greeting for the rhythm of each nearby turn.
      const line = person.lines[0];
      if (pose.action !== 'talk' || !line) {
        this.heard.delete(person);
        continue;
      }
      if (muffled) continue;
      const x = pose.x - player.x,
        z = pose.z - player.z;
      const distance = Math.hypot(x, z);
      if (!(distance < 10)) continue;
      if (muted) {
        this.heard.add(person);
        continue;
      }
      const pan = (0.76 * (Math.cos(player.yaw) * x + Math.sin(player.yaw) * z)) / (distance + 0.35);
      const gain = 0.24 * Math.min(1, (10 - distance) / 7.5);
      const active = this.current;
      if (active?.person === person) {
        following = true;
        if (t - this.moved >= 0.08 && (Math.abs(active.gain - gain) > 0.01 || Math.abs(active.pan - pan) > 0.02)) {
          this.moved = t;
          active.gain = gain;
          active.pan = pan;
          this.send({ kind: 'blurbMove', gain, pan });
        }
      }
      // Never queue up skipped voices or replay a turn when the listener walks back.
      if (this.heard.has(person)) continue;
      this.heard.add(person);
      if (distance < nearest) {
        nearest = distance;
        best = { person, text: line, gain, pan };
      }
    }
    if (!muted && this.current && !following) this.silence();
    if (best && !this.current) this.say(best, false, t);
  }
}
