// The page's side of the game's sound: its one audio context, made and woken by the player's first key or press, as a
// browser lets sound start only then. The game sends what to play; the page plays it, the mission's score among it.
import { type ScoreCommand, unhandled } from '../platform/messages.ts';
import { loadEarly } from './audioBank.ts';
import { Score, type ScoreAudio } from './score.ts';

/** How much sound the page's audio makes ahead of what it plays, seconds. A browser's own choice (10 ms or less)
 *  leaves no room for a busy machine, and the sound stops or crackles: measured under a heavy load in headless
 *  Chrome, 10 ms ran dry in five runs of seven, 20 ms in none of three. */
export const AUDIO_LATENCY_S = 0.02;
/** The fastest rate the page's audio runs at, hertz: as fast as hearing needs. A device set faster would make every
 *  sound's work two or four times as much. */
export const MOST_RATE = 48_000;

/** The page's audio made by `make`: at AUDIO_LATENCY_S, at the device's own rate up to MOST_RATE, the browser
 *  resampling past it; as it comes where a browser takes neither ask. */
export function openAudio(make: (options?: AudioContextOptions) => AudioContext): AudioContext {
  let audio: AudioContext;
  try {
    audio = make({ latencyHint: AUDIO_LATENCY_S });
  } catch {
    return make();
  }
  if (audio.sampleRate <= MOST_RATE) return audio;
  try {
    const slower = make({ latencyHint: AUDIO_LATENCY_S, sampleRate: MOST_RATE });
    void audio.close().catch(() => undefined);
    return slower;
  } catch {
    return audio;
  }
}

/** Whether `event` wakes the sound: a key, or any press on the canvas, mouse or finger, as the reference wakes its
 *  score; and a finger lifted, which is where a browser lets a touch start sound. */
export const wakesSound = (event: { readonly type: string }): boolean =>
  ['keydown', 'mousedown', 'pointerdown', 'pointerup'].includes(event.type);

/** The audio as the host uses it, and the score plays on it. */
export type Audio = ScoreAudio & Pick<AudioContext, 'close'>;

/** The mission's score as the host plays it. */
export type Scored = Pick<
  Score,
  | 'home'
  | 'unlock'
  | 'cue'
  | 'fx'
  | 'survey'
  | 'panthers'
  | 'rescue'
  | 'aftermath'
  | 'blurb'
  | 'blurbMove'
  | 'pause'
  | 'volume'
>;

export class SoundHost {
  private audio: Audio | null = null;
  /** Whether the page has no Web Audio: the game plays silent. */
  private silent = false;
  /** Whether the game has stopped: the sound is shut for good, and no press wakes it. */
  private closed = false;
  /** Whether the page is hidden, and whether the game has paused the score: either pauses it. */
  private pageHidden = false;
  private gamePaused = false;
  private readonly make: () => Audio;
  private readonly score: Scored;

  /** A host whose audio is made by `make`, playing the mission's `score`. */
  constructor(
    make: () => Audio = () => openAudio((options) => new AudioContext(options)),
    score: Scored = new Score(loadEarly()),
  ) {
    [this.make, this.score] = [make, score];
  }

  /** The title already unlocked this audio: the score warms on it during the fade. */
  adopt(audio: Audio): void {
    if (this.closed || this.audio) return;
    this.audio = audio;
    this.score.unlock(audio);
  }

  heard(event: { readonly type: string }): void {
    if (!wakesSound(event) || this.closed) return;
    if (!this.audio) {
      try {
        this.audio = this.make();
      } catch (error) {
        // A browser without Web Audio plays the game silent: the press that asked still reaches the game.
        if (!this.silent) console.warn('The game plays without sound:', error);
        this.silent = true;
        return;
      }
    }
    // The score plays on this audio, and wakes it unless it is paused.
    this.score.unlock(this.audio);
  }

  /** The page was hidden or shown: hidden, the score pauses, as The Hollow Orbit's does. */
  hidden(hidden: boolean): void {
    this.pageHidden = hidden;
    this.score.pause(this.pageHidden || this.gamePaused);
  }

  /** Carries out the game's sound commands. */
  run(commands: readonly ScoreCommand[]): void {
    for (const command of commands) {
      switch (command.kind) {
        case 'blurb':
          this.score.blurb(command.line, command.offset, command.gain, command.pan);
          break;
        case 'blurbMove':
          this.score.blurbMove(command.gain, command.pan);
          break;
        case 'home':
          this.score.home(command.action);
          break;
        case 'cue':
          this.score.cue(command.name);
          break;
        case 'fx':
          this.score.fx(command.voice, command.pan);
          break;
        case 'survey':
          this.score.survey(command.cues);
          break;
        case 'panthers':
          this.score.panthers(command.offset, command.pan, command.rear);
          break;
        case 'rescue':
          this.score.rescue(command.cue);
          break;
        case 'aftermath':
          this.score.aftermath(command.cue);
          break;
        case 'pause':
          this.gamePaused = command.paused;
          this.score.pause(this.pageHidden || this.gamePaused);
          break;
        case 'volume':
          this.score.volume(command.level, command.speech ?? 1, command);
          break;
        default:
          unhandled(command);
      }
    }
  }

  /** Shuts the sound for good, cutting off whatever plays: the game has stopped. */
  close(): void {
    this.closed = true;
    void this.audio?.close().catch(() => undefined);
    this.audio = null;
  }
}
