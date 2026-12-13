// The page's side of the game's sound: its one audio context, made and woken by the player's first key or press, as a
// browser lets sound start only then, and its clock told to the game's thread, which leads it (`SoundOut`). The game
// sends what to play; the page plays it.
import { type ClockSaid, type SoundCommand, unhandled } from '../platform/messages.ts';

/** How much sound the page's audio makes ahead of what it plays, seconds. A browser's own choice (10 ms or less)
 *  leaves no room for a busy machine, and the sound stops or crackles: measured under a heavy load in headless
 *  Chrome, 10 ms ran dry in five runs of seven, 20 ms in none of three. */
export const AUDIO_LATENCY_S = 0.02;
/** The fastest rate the page's audio runs at, hertz: as fast as hearing needs. A device set faster would make every
 *  sound's work two or four times as much. */
export const MOST_RATE = 48_000;
/** Page frames between the clock's tellings, so the game's reckoning of it never drifts far. */
const CLOCK_EVERY = 60;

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

/** Whether a browser lets sound start on `event`, as its gesture: a key or a mouse button going down. */
export const wakesSound = (event: { readonly type: string }): boolean =>
  event.type === 'keydown' || event.type === 'mousedown';

/** The audio as the host uses it. */
export type Audio = Pick<
  AudioContext,
  'currentTime' | 'state' | 'baseLatency' | 'resume' | 'close' | 'addEventListener'
>;

export class SoundHost {
  private audio: Audio | null = null;
  /** Whether the page has no Web Audio: the game plays silent. */
  private silent = false;
  /** Whether the game has stopped: the sound is shut for good, and no press wakes it. */
  private closed = false;
  private frames = 0;
  private readonly tell: (clock: ClockSaid) => void;
  private readonly make: () => Audio;
  private readonly epoch: () => number;

  /** A host telling the game its clock through `tell`, its audio made by `make`, its time `epoch` milliseconds. */
  constructor(
    tell: (clock: ClockSaid) => void,
    make: () => Audio = () => openAudio((options) => new AudioContext(options)),
    epoch: () => number = () => performance.timeOrigin + performance.now(),
  ) {
    [this.tell, this.make, this.epoch] = [tell, make, epoch];
  }

  /** The player did something: the audio is made and woken where the browser lets it start on it. */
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
      this.audio.addEventListener('statechange', () => this.clock());
    }
    if (this.audio.state !== 'running') void this.audio.resume().catch(() => undefined);
    this.clock();
  }

  /** Each page frame: the clock told now and then. */
  frame(): void {
    if (++this.frames % CLOCK_EVERY === 0) this.clock();
  }

  /** Carries out the game's sound commands. */
  run(commands: readonly SoundCommand[]): void {
    for (const command of commands) {
      switch (command.kind) {
        case 'play':
          // No sound is loaded yet: the game's sounds are the owner's, and come with the part that brings them.
          break;
        default:
          unhandled(command.kind);
      }
    }
  }

  /** Shuts the sound for good, cutting off whatever plays: the game has stopped. */
  close(): void {
    this.closed = true;
    void this.audio?.close().catch(() => undefined);
    this.audio = null;
  }

  private clock(): void {
    const audio = this.audio;
    if (!audio) return;
    this.tell({
      time: audio.currentTime,
      at: this.epoch(),
      running: audio.state === 'running',
      step: audio.baseLatency || 0,
    });
  }
}
