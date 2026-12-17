// The game's sound as its thread makes it: commands gathered through the frame and sent to the page as the frame
// begins to draw (`flush`), and the page's audio clock as the game reckons it here, run on from what the page last
// said and led far enough that a sound begun at it has not passed by the time the page plays it.
import type { ClockSaid, ScoreCommand, SoundCommand } from '../platform/messages.ts';
import type { Sound } from '../platform/platform.ts';

/** How far the clock leads the page's last word. The page's clock moves a buffer of its output at once (its step,
 *  10 ms at the least counted), so a word of it may be a whole step behind; the frame's commands wait from the
 *  clock's first read until they are sent, lately at most `waited`; and they take CROSSING_S more to cross. */
const LEAST_STEP_S = 0.01;
const CROSSING_S = 0.015;
/** The longest wait the clock leads by, seconds: a longer task is let be late rather than hold every sound after it
 *  back as far. A wait counted is let go at WAIT_FALL seconds a second, so the clock slows a hundredth for it and
 *  never goes back. */
const WAIT_MOST_S = 0.1;
const WAIT_FALL = 0.01;

/** The time now on both threads' shared count, milliseconds. */
const epochNow = (): number => performance.timeOrigin + performance.now();

export class SoundOut implements Sound {
  private heard: ClockSaid = { time: 0, at: 0, running: false, step: 0 };
  /** The clock as last answered, which it never goes back from. */
  private shown = 0;
  /** When the clock was first read since the last send, or null; the longest a frame's commands have waited lately,
   *  seconds, as it stood when last measured. */
  private readAt: number | null = null;
  private waited = 0;
  private waitedAt = 0;
  private commands: SoundCommand[] = [];
  private readonly send: (commands: readonly SoundCommand[]) => void;
  private readonly epoch: () => number;

  constructor(send: (commands: readonly SoundCommand[]) => void, epoch: () => number = epochNow) {
    [this.send, this.epoch] = [send, epoch];
  }

  /** The page read its clock. */
  heardClock(clock: ClockSaid): void {
    this.heard = clock;
  }

  now(): number {
    const nowMs = this.epoch();
    this.readAt ??= nowMs;
    const since = this.heard.running ? Math.max(0, (nowMs - this.heard.at) / 1000) : 0;
    const lead = Math.max(LEAST_STEP_S, this.heard.step) + this.waited + CROSSING_S;
    this.shown = Math.max(this.shown, this.heard.time + since + lead);
    return this.shown;
  }

  play(sound: string, when: number): void {
    this.commands.push({ kind: 'play', sound, at: when });
  }

  score(command: ScoreCommand): void {
    this.commands.push(command);
  }

  /** Sends the frame's commands, as its drawing begins rather than once it is done: held through a slow draw, every
   *  sound would have to be led that much further, and heard that much later. */
  flush(): void {
    const nowMs = this.epoch();
    if (this.readAt !== null && this.commands.length > 0) {
      const fallen = this.waited - (WAIT_FALL * (nowMs - this.waitedAt)) / 1000;
      const wait = (nowMs - this.readAt) / 1000;
      this.waited = Math.max(0, fallen, wait <= WAIT_MOST_S ? wait : 0);
      this.waitedAt = nowMs;
    }
    this.readAt = null;
    if (this.commands.length === 0) return;
    const commands = this.commands;
    this.commands = [];
    this.send(commands);
  }
}

/** The mission's sound event `fx(name, pan, voice)`, as The Hollow Orbit's shell plays it: the effect `voice`, the
 *  event's `name` unless its rules voice it otherwise (a weak point's `weak` as `bwCrack`, `bwOpen` or `bwDeath`), at
 *  `pan`; a null voice marks the event silent, and sends nothing. */
export function effect(sound: Sound, name: string, pan = 0, voice: string | null = name): void {
  if (voice) sound.score({ kind: 'fx', voice, pan });
}
