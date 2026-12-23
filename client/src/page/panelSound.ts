// The menus' own sounds: a move, a panel opening or closing, a change of clothes, a purchase. The game's audio is
// suspended while its menu is open, so these play on a second context, which sleeps between them.
import type { ArtName } from '../platform/art.ts';
import { soundOf } from '../platform/soundSheet.ts';
import { type LoadAudio, fetchAudio } from './audioBank.ts';
import { effectGain } from './soundMeasure.ts';

export type PanelCue = 'menu.move' | 'menu.open' | 'menu.close' | 'menu.wear' | 'court.buy' | 'court.refuse';
/** How late a sound may come to its moment, and how long a new panel's own sound has it alone: its first control's
 *  focus is no move. */
const LATE_MS = 200;
const ALONE_MS = 120;

type Context = Pick<
  AudioContext,
  'createBufferSource' | 'createGain' | 'decodeAudioData' | 'destination' | 'resume' | 'suspend' | 'close'
>;

export class PanelSound {
  private audio: Context | null = null;
  private readonly takes = new Map<PanelCue, Promise<AudioBuffer>>();
  private playing = 0;
  private last = -Infinity;
  private readonly make: () => Context;
  private readonly load: LoadAudio;
  private readonly clock: () => number;

  constructor(make: () => Context, load: LoadAudio = fetchAudio, clock = () => performance.now()) {
    [this.make, this.load, this.clock] = [make, load, clock];
  }

  /** Plays `cue` at `volume`, from 0 to 1. A page with no Web Audio, or a sound that did not load, stays silent. */
  play(cue: PanelCue, volume: number): void {
    const asked = this.clock();
    if (!(volume > 0) || (cue === 'menu.move' && asked - this.last < ALONE_MS)) return;
    if (cue !== 'menu.move') this.last = asked;
    try {
      this.audio ??= this.make();
    } catch {
      return;
    }
    const audio = this.audio;
    let take = this.takes.get(cue);
    if (!take) {
      take = this.load(`freesound/${soundOf(cue).recording}` as ArtName).then((bytes) => audio.decodeAudioData(bytes));
      this.takes.set(cue, take);
      take.catch(() => this.takes.delete(cue));
    }
    void take
      .then(async (buffer) => {
        await audio.resume();
        if (this.audio !== audio || this.clock() - asked > LATE_MS) return this.rest();
        const source = audio.createBufferSource();
        const level = audio.createGain();
        source.buffer = buffer;
        level.gain.value = effectGain(cue, { buffer, gain: 1 }) * volume;
        source.connect(level).connect(audio.destination);
        this.playing++;
        source.onended = () => {
          level.disconnect();
          this.playing--;
          this.rest();
        };
        source.start();
      })
      .catch(() => undefined);
  }

  private rest(): void {
    if (!this.playing) void this.audio?.suspend().catch(() => undefined);
  }

  close(): void {
    void this.audio?.close().catch(() => undefined);
    this.audio = null;
  }
}
