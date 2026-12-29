// Voice follows the caption selected for this tick, including the archive's interruptions.
// Raw room announcements also contain earlier versions of the dialogue and visor prompts.
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { present, reading, type Presented } from '../mission/crew/reading.ts';
import { commandRadio, liveCaption, type Performed } from '../mission/dialogue.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';

type Command = Extract<ScoreCommand, { kind: 'blurb' }>;

function sameCue(one: Performed, other: Performed): boolean {
  return (
    one.who === other.who &&
    one.text === other.text &&
    one.script === other.script &&
    one.alias === other.alias &&
    one.channel === other.channel &&
    one.command?.serial === other.command?.serial &&
    Math.abs(one.born - other.born) < 1e-6 &&
    Math.abs(one.end - other.end) < 1e-6 &&
    one.voice?.identity === other.voice?.identity &&
    one.voice?.take === other.voice?.take &&
    one.voice?.speaker === other.voice?.speaker &&
    one.voice?.channel === other.voice?.channel &&
    one.voice?.slot === other.voice?.slot &&
    one.voice?.mood === other.voice?.mood
  );
}

export class SpeechTrack {
  private held:
    { note: Presented; step: MissionState['step']; seed: number | undefined; call: string | undefined } | undefined;
  private current: Presented | null = null;
  private keyed = false;
  private time = 0;
  private readonly send: (command: Command) => void;
  private readonly keyRadio: (() => void) | undefined;

  constructor(send: (command: Command) => void, keyRadio?: () => void) {
    this.keyRadio = keyRadio;
    this.send = send;
  }

  get active(): boolean {
    return this.current !== null;
  }

  stop(): void {
    this.held = undefined;
    this.silence();
  }

  private silence(): void {
    if (!this.current) return;
    this.current = null;
    this.send({ kind: 'blurb', line: null, offset: 0 });
  }

  // The room sends fresh objects at each tick. Keep one take across a temporary
  // interruption, but never lend it to a new recruit, a replacement cue or a retry.
  caption(run: MissionState, note: Performed | null | undefined): Presented | null {
    if (!note) return null;
    const actor = note.who === 'You' || note.script ? fieldIdentity(run.profile) : null;
    const seed = actor?.soldier?.seed,
      call = actor?.call;
    const held = this.held;
    if (held && held.step === run.step && held.seed === seed && held.call === call && sameCue(held.note, note))
      return held.note;
    const shown = present(run, note);
    this.held = { note: shown, step: run.step, seed, call };
    this.keyed = false;
    return shown;
  }

  follow(run: MissionState, hidden: boolean): void {
    const { t } = run;
    if (run.dead || !Number.isFinite(t)) return this.stop();
    const active = liveCaption(run.note, t);
    // Conquest already displays a live countdown. Its fixed radio script never replaces the HUD.
    const cue = active && !active.voice ? active : (commandRadio(run) ?? active);
    if (run.note && !cue) return this.stop();
    if (hidden || !cue) {
      if (this.held && (t >= this.held.note.end || t < this.held.note.born - 1e-6)) return this.stop();
      return this.silence();
    }
    // Pause suspends the audio clock. The same caption resumes without another attack.
    if (run.paused) return;
    const note = this.caption(run, cue)!;
    const replay = t < this.time;
    this.time = t;
    if (!replay && this.current === note) return;
    const line = reading(run, note);
    if (!line) return this.silence();
    this.current = note;
    const offset = Math.max(0, t - note.born);
    // The older room prompt can fall halfway through the player's reply. Only key
    // a new transmission, never an offset resume. Drills retain the room's own FX.
    if (
      !this.keyed &&
      offset < 0.04 &&
      !note.voice &&
      line.speaker === 'Venn' &&
      line.channel === 'radio' &&
      !run.profile?.practice &&
      !run.profile?.drill
    )
      this.keyRadio?.();
    this.keyed = true;
    this.send({ kind: 'blurb', line, offset });
  }
}
