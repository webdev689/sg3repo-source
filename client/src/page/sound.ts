// The page's side of the game's sound: its one audio context, made and woken by the player's first key or press, as a
// browser lets sound start only then. The game sends what to play; the page plays it, the mission's score among it.
import { type Reflection, type ScoreCommand, unhandled } from '../platform/messages.ts';
import type { Line } from '../platform/words.ts';
import { loadEarly } from './audioBank.ts';
import { type PanelCue, PanelSound } from './panelSound.ts';
import { listen } from './placedSound.ts';
import { AttackMix } from './attackMix.ts';
import { Score, type ScoreAudio } from './score.ts';
import { FoundryPlayback } from './foundryPlayback.ts';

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
  | 'planet'
  | 'reflect'
  | 'fx'
  | 'survey'
  | 'held'
  | 'strike'
  | 'guns'
  | 'panthers'
  | 'rescue'
  | 'aftermath'
  | 'blurb'
  | 'blurbMove'
  | 'pause'
  | 'volume'
> &
  Partial<Pick<Score, 'state'>>;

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
  /** The menus' own sounds, and how loud the player has effects. */
  private readonly panels: Pick<PanelSound, 'play' | 'close'>;
  private effects = 1;
  private attacks: AttackMix | undefined;
  private space: Reflection | null = null;
  readonly reports: FoundryPlayback;
  private alert: Line | null = null;

  /** A host whose audio is made by `make`, playing the mission's `score`, and the menus' sounds on `panels`. */
  constructor(
    make: () => Audio = () => openAudio((options) => new AudioContext(options)),
    score: Scored = new Score(loadEarly()),
    panels: Pick<PanelSound, 'play' | 'close'> = new PanelSound(() =>
      openAudio((options) => new AudioContext(options)),
    ),
  ) {
    [this.make, this.score, this.panels] = [make, score, panels];
    this.reports = new FoundryPlayback(score);
  }

  /** Plays a menu's own sound, which the game's pause does not silence. */
  panel(cue: PanelCue): void {
    if (!this.closed && !this.pageHidden) this.panels.play(cue, this.effects);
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
    if (this.closed) return;
    if (hidden !== this.pageHidden) this.reports.stop();
    this.pageHidden = hidden;
    this.score.pause(this.pageHidden || this.gamePaused);
  }

  notice(line: Line, shown: boolean): void {
    if (!shown && line !== this.alert) return;
    this.reports.stop();
    this.alert = shown ? line : null;
  }

  /** Carries out the game's sound commands. */
  run(commands: readonly ScoreCommand[]): void {
    if (this.closed) return;
    for (const command of commands) {
      switch (command.kind) {
        case 'blurb':
          this.score.blurb(command.line, command.offset, command.gain, command.pan);
          break;
        case 'blurbMove':
          this.score.blurbMove(command.gain, command.pan, command.obstruction);
          break;
        case 'home':
          if (typeof command.action === 'number') this.attacks?.clear();
          this.score.home(command.action);
          break;
        case 'cue':
          if (['title', 'identity', 'signal'].includes(command.name)) this.attacks?.clear();
          this.score.cue(command.name);
          break;
        case 'planet':
          this.score.planet(command.planet);
          break;
        case 'fx':
          if (command.attack) {
            if (command.attack.phase === 'stop') {
              this.attacks?.play(command.voice, command.attack, 0);
            } else if (
              this.audio &&
              !this.closed &&
              !this.pageHidden &&
              !this.gamePaused &&
              this.effects > 0 &&
              this.audio.state === 'running'
            ) {
              if (!this.attacks) {
                this.attacks = new AttackMix(this.audio, this.effects);
                this.attacks.reflect(this.space);
              }
              this.attacks.play(
                command.voice,
                command.attack,
                this.score.state?.().effects ?? 0,
                command.at,
                command.gain,
              );
            }
            break;
          }
          if (command.voice === 'planet.cut') this.attacks?.clear();
          this.score.fx(command.voice, command.pan, command.gain, command.at, undefined, command.rate, command.shot);
          break;
        case 'reflections':
          this.space = command.mode;
          this.score.reflect(this.space);
          this.attacks?.reflect(this.space);
          break;
        case 'ear':
          if (this.audio) listen(this.audio, command.ear);
          break;
        case 'guns':
          this.score.guns(command.names);
          break;
        case 'foundryShot':
          if (
            !this.closed &&
            !this.pageHidden &&
            !this.gamePaused &&
            !this.alert &&
            this.effects > 0 &&
            this.audio?.state === 'running'
          ) {
            this.reports.shot(command);
          }
          break;
        case 'survey':
          this.score.survey(command.cues);
          break;
        case 'held':
          this.score.held(command.sounds);
          break;
        case 'panthers':
          this.score.panthers(command.offset, command.pan, command.rear);
          break;
        case 'strike':
          this.score.strike(command.sound);
          break;
        case 'rescue':
          this.score.rescue(command.cue);
          break;
        case 'aftermath':
          this.score.aftermath(command.cue);
          break;
        case 'pause':
          if (command.paused !== this.gamePaused) this.reports.stop();
          this.gamePaused = command.paused;
          this.score.pause(this.pageHidden || this.gamePaused);
          break;
        case 'volume': {
          const effects = command.level * (command.effects ?? 1);
          if (effects > 0 !== this.effects > 0) this.reports.stop();
          this.effects = effects;
          this.attacks?.volume(effects);
          this.score.volume(command.level, command.speech ?? 1, command);
          break;
        }
        default:
          unhandled(command);
      }
    }
    this.attacks?.trim(this.score.state?.().effects ?? 0);
  }

  /** Shuts the sound for good, cutting off whatever plays: the game has stopped. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.attacks?.clear();
    this.attacks = undefined;
    if (this.audio) this.score.blurb(null, 0);
    this.reports.select(null);
    this.panels.close();
    void this.audio?.close().catch(() => undefined);
    this.audio = null;
  }
}
