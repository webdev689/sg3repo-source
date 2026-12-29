// Voice follows the caption selected for this tick, including the archive's interruptions.
// Raw room announcements also contain earlier versions of the dialogue and visor prompts.
import { calls, incidents } from '../platform/battle.ts';
import { letters } from '../platform/postMark.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { Performed } from '../mission/dialogue.ts';
import type { BlurbLine, ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import { stageOf } from '../platform/introStage.ts';

type Command = Extract<ScoreCommand, { kind: 'blurb' }>;

const team = ['Iles', 'Okafor', 'Reyes'];
/** The soldiers sent down, who speak from beside the player. */
const recruits = ['Kovac', 'Adair', 'Moss'];

/** Keep a speaker's voice across radio calls and recorder labels. */
function voice(run: MissionState, caption: Performed): BlurbLine | null {
  const { who, text, end, born } = caption;
  const words = {
    text,
    duration: end - born,
    ...(caption.script && { script: caption.script, alias: fieldIdentity(run.profile).call || 'Four' }),
  };
  // Terminal entries share the caption queue with Dispatch and the three recordings.
  if (run.expedition) return caption.channel ? { ...words, speaker: who, channel: caption.channel } : null;
  if (who === 'Venn' && stageOf(run.step).inPerson) return { ...words, speaker: who, channel: 'near' };
  if (who === 'You' || recruits.includes(who)) return { ...words, speaker: who, channel: 'near' };
  // Search Team 04 only speaks live before the channel goes dead.
  if (who === 'Venn' || (stageOf(run.step).squadRadio && team.includes(who)))
    return { ...words, speaker: who, channel: 'radio' };
  const [speaker, source] = who.split('/');
  if (speaker && team.includes(speaker.trim()) && source?.endsWith('recorder'))
    return { ...words, speaker: speaker.trim(), channel: 'recording' };
  return null;
}

// The HUD counts down Fleetfall every second. A transmission has one unchanging
// text and start time, so the radio never restarts on a new number or a seat change.
function commandRadio({ conquest, t }: MissionState): Performed | null {
  const field = conquest?.theater;
  if (!field?.event || !conquest || conquest.won !== null || conquest.outcome) return null;
  const elapsed = conquest.t - field.started;
  const duration = field.event === 5 ? 1.15 : 2.78;
  if (elapsed < 0 || elapsed >= duration) return null;
  const born = t - elapsed;
  const post = [5, 7, 8].includes(field.event) ? '' : ' ' + letters[field.target];
  const distress = field.event === 1 || field.event === 3;
  return {
    who: conquest.ours + (distress ? ' patrol' : ' command'),
    text: incidents[field.event] + post + '. ' + calls[field.event],
    born,
    end: born + duration,
  };
}

export class SpeechTrack {
  private current: Performed | null = null;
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
    if (!this.current) return;
    this.current = null;
    this.send({ kind: 'blurb', line: null, offset: 0 });
  }

  follow(run: MissionState, hidden: boolean): void {
    const { t } = run;
    const current = run.note && t >= run.note.born - 1e-6 && t < run.note.end ? run.note : null;
    const note: Performed | null = current ?? commandRadio(run);
    if (hidden || run.dead || !note || t < note.born - 1e-6 || t >= note.end) return this.stop();
    // Pause suspends the audio clock. The same caption resumes without another attack.
    if (run.paused) return;
    const prior = this.current;
    const replay = t < this.time;
    this.time = t;
    // A recording can cross a doorway. Its start time, not the room, identifies it.
    if (
      !replay &&
      prior &&
      prior.who === note.who &&
      prior.text === note.text &&
      prior.script === note.script &&
      Math.abs(prior.born - note.born) < 1e-6
    )
      return;
    const line: BlurbLine | null = current
      ? voice(run, note)
      : {
          speaker: note.who,
          text: note.text,
          duration: note.end - note.born,
          channel: 'radio',
        };
    if (!line) return this.stop();
    this.current = note;
    const offset = Math.max(0, t - note.born);
    // The older room prompt can fall halfway through the player's reply. Only key
    // a new transmission, never an offset resume. Drills retain the room's own FX.
    if (
      offset < 0.04 &&
      line.speaker === 'Venn' &&
      line.channel === 'radio' &&
      !run.profile?.practice &&
      !run.profile?.drill
    )
      this.keyRadio?.();
    this.send({ kind: 'blurb', line, offset });
  }
}
