import { clockedBuffer } from './clockedBuffer.ts';
// The descent and the sound of Sol Court share an audio clock. Decode them
// independently so a slow court download cannot hold back the warp cue.
import { fetchAudio, retryAudio } from './audioBank.ts';

type Piece = 'raum/arrival' | 'raum/court' | 'raum/transmit';

const ARRIVAL_SECONDS = 57;

export class HomeScore {
  private readonly audio: BaseAudioContext;
  private readonly output: AudioNode;
  private readonly load: (piece: Piece) => Promise<ArrayBuffer>;
  private readonly pending = new Map<Piece, Promise<AudioBuffer>>();
  private readonly voices = new Map<AudioBufferSourceNode, GainNode>();
  private generation = 0;

  constructor(
    audio: BaseAudioContext,
    output: AudioNode = audio.destination,
    load: (piece: Piece) => Promise<ArrayBuffer> = fetchAudio,
  ) {
    this.audio = audio;
    this.output = output;
    this.load = load;
  }

  private piece(name: Piece): Promise<AudioBuffer> {
    let result = this.pending.get(name);
    if (!result) {
      result = retryAudio(async () => {
        const pcm = await this.audio.decodeAudioData(await this.load(name));
        return clockedBuffer(pcm, name === 'raum/court' ? 96 : name === 'raum/arrival' ? 57 : 3.5);
      }, true);
      this.pending.set(name, result);
      void result.catch(() => this.pending.delete(name));
    }
    return result;
  }

  /** A visit from the deck starts in the square and needs no descent audio. */
  async warmCourt(): Promise<void> {
    await Promise.all([this.piece('raum/transmit'), this.piece('raum/court')]);
  }

  /** Optional during extraction. A failed request is retried on the next play. */
  async prepare(): Promise<void> {
    await Promise.all([this.piece('raum/arrival'), this.warmCourt()]);
  }

  /** Seek on skip. Keep the embedded transfer and start the court at the same sample boundary. */
  play(position = 0, anchor = this.audio.currentTime): void {
    this.stop();
    const start = anchor - position;
    if (position < ARRIVAL_SECONDS) this.schedule('raum/arrival', start);
    this.schedule('raum/court', start + ARRIVAL_SECONDS);
  }

  transmit(): void {
    this.schedule('raum/transmit', this.audio.currentTime);
  }

  private schedule(name: Piece, start: number): void {
    const token = this.generation;
    void this.piece(name)
      .then((buffer) => {
        if (name !== 'raum/transmit' && token !== this.generation) return;
        const audio = this.audio;
        const loop = name === 'raum/court';
        const when = Math.max(start, audio.currentTime);
        const offset = when - start;
        if (!loop && offset >= buffer.duration) return;
        const source = audio.createBufferSource();
        const gain = audio.createGain();
        source.buffer = buffer;
        source.loop = loop;
        // Loop the 30 scored bars even on decoders which expose codec padding.
        if (loop) source.loopEnd = Math.min(96, buffer.duration);
        source.connect(gain);
        gain.connect(this.output);
        if (offset > 0.01) {
          gain.gain.setValueAtTime(0, when);
          gain.gain.linearRampToValueAtTime(1, when + 0.045);
        }
        source.onended = () => {
          this.voices.delete(source);
          source.disconnect();
          gain.disconnect();
          // Only a commander's first flight plays the descent, and a minute of it is 22 MB decoded.
          if (name === 'raum/arrival') this.pending.delete(name);
        };
        // A transfer straddles two scores. Let its tail finish over the incoming area.
        if (name !== 'raum/transmit') this.voices.set(source, gain);
        source.start(when, offset % (source.loopEnd || buffer.duration));
        if (name === 'raum/arrival') source.stop(start + ARRIVAL_SECONDS);
      })
      .catch((error: unknown) => console.warn('Raum score failed', name, error));
  }

  stop(): void {
    this.generation++;
    const now = this.audio.currentTime;
    for (const [source, gain] of this.voices) {
      const level = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.06);
      source.stop(now + 0.065);
    }
    this.voices.clear();
  }
}
