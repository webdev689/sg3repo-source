import { canAddress, voiceSeed, soldierVoice } from './courtResidents.ts';
import { CourtTalk, type Utterance } from './courtTalk.ts';
import type { CourtReports } from './courtReports.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import { residentHz, type City, type Person } from '../gpu/raumData.ts';
import type { ScoreCommand } from '../platform/messages.ts';

type Command = Extract<ScoreCommand, { kind: 'blurb' | 'blurbMove' }>;
type Listener = { x: number; z: number; yaw: number };
interface Resident {
  readonly person: Person;
  /** Keep the turn alive across a pause or closed door, even if its voice has to stop. */
  readonly muffled?: boolean;
  readonly remark?: string;
  readonly response?: string;
  readonly trackTime?: number;
  readonly pose: { x: number; z: number; action: string; age?: number };
}
interface Source {
  readonly person: Person;
  gain: number;
  pan: number;
  obstruction: number;
}
type Voice = Source & Utterance;
interface Answer extends Utterance {
  readonly person: Person;
  readonly lead: Person;
  readonly confirm?: () => boolean;
  readonly by: number;
}
export interface Overheard {
  readonly text: string;
  readonly born: number;
  readonly end: number;
}

const reach = 10;
const readable = (voice: Pick<Voice, 'gain' | 'obstruction'>) => !voice.obstruction && voice.gain >= 0.08;
const distance = (pose: Resident['pose'], player: Listener) => Math.hypot(pose.x - player.x, pose.z - player.z);

// Both walkers use the same six-sample clock. Read the actual clip boundaries, including a route's loop seam.
// Look ahead only on a new turn. Speech never delays a sprite or plays through its walk away.
function boundary(person: Person, t: number, talking: boolean) {
  const { track } = person;
  if (!track.length) return talking ? 2.15 : 0;
  const frame = t * residentHz;
  const first = Math.floor(frame);
  const limit = Math.min(track.length, residentHz * 8);
  for (let i = 0; i < limit; i++) {
    if ((track[(first + i) % track.length]![3] === 'talk') !== talking) return (first + i - frame) / residentHz;
  }
  return talking ? 2.15 : 0;
}

export class CourtSpeech {
  private readonly send: (command: Command) => void;
  // A departing recruit can disappear between two frames of another person's turn.
  private heard = new WeakSet<Person>();
  private readonly talk: CourtTalk;
  private current: Voice | null = null;
  private answer: Answer | null = null;
  private caption: Overheard | undefined;
  private direct = false;
  private end = 0;
  private quietUntil = 0;
  private moved = 0;
  private take = 0;

  constructor(send: (command: Command) => void, reports?: CourtReports) {
    this.send = send;
    this.talk = new CourtTalk(reports);
  }

  private silence(): void {
    if (this.current) this.send({ kind: 'blurb', line: null, offset: 0 });
    this.displaced();
  }

  /** A new foreground voice already replaced this one. Don't send a stop to its channel. */
  displaced(): void {
    this.current = this.answer = null;
    this.caption = undefined;
    this.direct = false;
  }

  /** Transfers and menus cancel both halves. The next visit still has the recent topics. */
  stop(): void {
    this.silence();
    this.heard = new WeakSet();
    this.quietUntil = this.end = 0;
  }

  private say(voice: Voice, direct: boolean, t: number, acceptReport?: () => boolean, clock: number | null = t): void {
    const { person, text, mood, gain, pan, obstruction } = voice;
    const length = Math.max(0.55, text.length * 0.063);
    const duration = direct
      ? Math.min(10, length)
      : Math.min(clock === null ? 2.15 : boundary(person, clock, true), 2.35, Math.max(1.38, length));
    if (!direct && duration < 1) {
      this.answer = null;
      return;
    }
    if (acceptReport && (!readable(voice) || !acceptReport())) return;
    this.current = voice;
    this.direct = direct;
    this.end = t + duration;
    this.caption = direct ? undefined : { text, born: t, end: this.end };
    this.moved = t;
    if (!direct && mood && !this.answer) this.quietUntil = this.end + 1.65;
    const identity = soldierVoice(person);
    this.send({
      kind: 'blurb',
      line: {
        speaker: voiceSeed(person),
        text,
        duration,
        channel: person.id === 'court-dispatch' ? 'radio' : 'near',
        ...(identity && { identity }),
        ...(mood && { mood, take: this.take++ }),
        ...(obstruction && { obstruction }),
      },
      offset: 0,
      gain,
      pan,
    });
  }

  private hear(item: Resident, player: Listener, sight?: City['blocks']) {
    const { pose } = item;
    const x = pose.x - player.x,
      z = pose.z - player.z;
    const range = Math.hypot(x, z);
    const pan = (0.76 * (Math.cos(player.yaw) * x + Math.sin(player.yaw) * z)) / (range + 0.35);
    const gain = 0.24 * Math.min(1, (reach - range) / 7.5);
    const obstruction = sight && courtObstructed(sight, player.x, player.z, pose.x, pose.z) ? 1 : 0;
    return { gain, pan, obstruction };
  }

  private move(item: Resident, player: Listener, t: number, sight?: City['blocks']) {
    const voice = this.current;
    if (!voice || t - this.moved < 0.08) return;
    this.moved = t;
    const next = this.hear(item, player, sight);
    if (
      Math.abs(voice.gain - next.gain) <= 0.01 &&
      Math.abs(voice.pan - next.pan) <= 0.02 &&
      voice.obstruction === next.obstruction
    )
      return;
    Object.assign(voice, next);
    this.send({ kind: 'blurbMove', ...next });
  }

  private begin(voice: Source, crowd: readonly Resident[], player: Listener, t: number, captions: boolean) {
    const { person } = voice;
    const actor = crowd.find((item) => item.person === person);
    // Guards salute outside their patrol track. Visitors speak on the clock used to sample their pose.
    const clock = actor?.pose.action === 'salute' ? null : actor?.trackTime;
    if (this.answer?.person === person) {
      const { text, mood, confirm } = this.answer;
      this.answer = null;
      if (confirm && !captions) return;
      this.say({ ...voice, text, ...(mood && { mood }) }, false, t, confirm, clock);
      return;
    }
    const turn = this.talk.open(person, crowd, captions && !voice.obstruction && voice.gain >= 0.14);
    if (!turn) return;
    const { reply, ...line } = turn;
    if (reply) {
      const other = crowd.find((each) => each.person === reply.person);
      const wait = boundary(reply.person, other?.trackTime ?? t, false);
      if (wait > 0 && other && distance(other.pose, player) < reach)
        this.answer = { ...reply, lead: person, by: t + wait + 0.4 };
    }
    this.say({ ...voice, ...line }, false, t, undefined, clock);
  }

  follow(
    people: readonly Resident[],
    player: Listener,
    t: number,
    talking?: Person,
    text = '',
    sight?: City['blocks'],
    captions = true,
  ): Overheard | undefined {
    // A caption owns the channel until closed, even when its audio has finished.
    if (talking && text) {
      this.answer = null;
      if (!this.direct || this.current?.person !== talking || this.current.text !== text)
        this.say(
          {
            person: talking,
            text,
            gain: 0.62,
            pan: 0,
            obstruction: 0,
            ...(canAddress(talking) && { mood: 'relaxed' }),
          },
          true,
          t,
        );
    } else if (this.direct) {
      this.silence();
      this.quietUntil = t + 0.32;
    }
    if (!this.direct && t >= this.end) {
      this.current = null;
      this.caption = undefined;
    }
    const waiting = this.answer;
    if (
      waiting &&
      (t > waiting.by ||
        ![waiting.lead, waiting.person].every((person) =>
          people.some((entry) => entry.person === person && distance(entry.pose, player) < reach),
        ))
    )
      this.answer = null;
    const muted = this.direct || t < this.quietUntil;
    let best: Source | undefined;
    let nearest = reach;
    let following = false;
    for (const item of people) {
      const { person, pose } = item;
      if ((!item.remark && (pose.action !== 'talk' || !person.lines[0])) || canAddress(person)) {
        this.heard.delete(person);
        continue;
      }
      if (item.muffled) continue;
      const range = distance(pose, player);
      if (!(range < reach)) continue;
      if (!this.direct && this.current?.person === person) {
        following = true;
        this.move(item, player, t, sight);
      }
      // Missed turns never queue up. A late arrival cannot trigger a reply without its opening.
      if (this.heard.has(person)) continue;
      this.heard.add(person);
      if (muted || (pose.action !== 'salute' && (pose.age ?? 0) > 0.4)) continue;
      if (this.answer ? this.answer.person !== person : this.talk.isReply(person.id)) continue;
      // A clear conversation on this side of a wall wins over muffled voices behind it.
      const candidate = this.hear(item, player, sight);
      if (best && readable(best) && !readable(candidate)) continue;
      if (range < nearest || (best && !readable(best) && readable(candidate))) {
        nearest = range;
        best = { person, ...candidate };
      }
    }
    if (!this.direct && this.current && !following) this.silence();
    if (best && !this.current) this.begin(best, people, player, t, captions);
    const voice = this.current;
    return captions && voice && readable(voice) ? this.caption : undefined;
  }
}
