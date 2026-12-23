// Keep direction sounds off the speech fader. Each hit uses the same audio clock as
// its words, even if the decoder finishes after the caption starts.
import { timeline } from '../platform/directions.ts';
import type { ArtName } from '../platform/art.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { gainOf, RECORDED, type Take } from '../platform/soundSheet.ts';
import { retryAudio, type AudioBank, type LoadAudio } from './audioBank.ts';
import { BlurbPlayer } from './blurb.ts';

// The editor takes the middle of long beds, removes DC and fades the trimmed end.
// Never change the bank's shared sample or take a second copy of a whole loop.
function excerpt(audio: BaseAudioContext, buffer: AudioBuffer, seconds: number): AudioBuffer {
  const rate = buffer.sampleRate;
  const first = buffer.duration > 9 ? 6 * rate : 0;
  const length = Math.min(buffer.length - first, Math.round(rate * seconds));
  const clip = audio.createBuffer(1, length, rate);
  const samples = clip.getChannelData(0);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const source = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) samples[i] = samples[i]! + source[first + i]! / buffer.numberOfChannels;
  }
  const mean = samples.reduce((sum, value) => sum + value, 0) / length;
  const release = Math.min(Math.floor(length / 4), Math.round((2300 * rate) / 24000));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const fadeIn = Math.min(1, i / Math.max(1, 0.004 * rate - 1));
    const fadeOut = Math.min(1, (length - i - 1) / Math.max(1, release - 1)) ** 1.4;
    samples[i] = (samples[i]! - mean) * fadeIn * fadeOut;
    peak = Math.max(peak, Math.abs(samples[i]!));
  }
  if (peak > 0) for (let i = 0; i < length; i++) samples[i] = samples[i]! / peak;
  return clip;
}

type Layer = { player: BlurbPlayer; level: number };
export class DialogueEffects {
  private readonly audio: BaseAudioContext;
  private readonly bus: AudioNode;
  private readonly bank: AudioBank;
  private readonly load: LoadAudio;
  private readonly clips = new Map<Take, Promise<AudioBuffer>>();
  private readonly layers = new Set<Layer>();
  private gain = 1;
  private pan = 0;
  private warmed = false;

  constructor(audio: BaseAudioContext, bus: AudioNode, bank: AudioBank, load: LoadAudio) {
    this.audio = audio;
    this.bus = bus;
    this.bank = bank;
    this.load = load;
  }

  private async decode(id: Take): Promise<AudioBuffer> {
    const { recording, seconds } = RECORDED[id];
    if (recording.startsWith('dialogue.'))
      return retryAudio(
        async () => this.audio.decodeAudioData(await this.load(`freesound/${recording}` as ArtName)),
        true,
      );
    const source = await this.bank.buffer(recording);
    if (!source) throw Error('Missing dialogue take ' + recording);
    return excerpt(this.audio, source.buffer, seconds);
  }

  /** The take `id` as it plays: cut to its length and turned up to full. */
  clip(id: Take): Promise<AudioBuffer> {
    const cached = this.clips.get(id);
    if (cached) return cached;
    const ready = this.decode(id).catch((error: unknown) => {
      this.clips.delete(id);
      throw error;
    });
    this.clips.set(id, ready);
    return ready;
  }

  // Start on the first radio exchange, after the title. Unused directions stay cold.
  private warm() {
    if (this.warmed) return;
    this.warmed = true;
    const needed: Take[] = ['hum', 'lattice', 'scream', 'static', 'screech'];
    void Promise.allSettled(needed.map((id) => this.clip(id)));
  }

  follow(line: BlurbLine | null, offset: number, gain: number, pan: number, when: number) {
    for (const { player } of this.layers) player.stop(when);
    this.layers.clear();
    if (!line) return;
    if (line.channel === 'radio') this.warm();
    if (!line.script?.includes('*') || !Number.isFinite(offset) || offset >= line.duration) return;
    this.gain = gain;
    this.pan = pan;
    for (const beat of timeline(line.script, line.alias || 'Four', Math.min(12, line.duration))) {
      if (!beat.hits || !beat.seconds || beat.start + beat.seconds <= offset) continue;
      const scale = beat.seconds / beat.span;
      for (const hit of beat.hits) {
        const start = when + beat.start + hit.at * scale - offset;
        const take = RECORDED[hit.id];
        if (start + take.seconds * scale <= when) continue;
        const layer = { player: new BlurbPlayer(this.audio, this.bus), level: hit.level * gainOf(take.level) };
        this.layers.add(layer);
        void this.clip(hit.id)
          .then((buffer) => {
            // An interruption, a skip or a rewind invalidates outstanding decodes.
            if (!this.layers.has(layer)) return;
            layer.player.playBuffer(buffer, 0, this.gain * layer.level, this.pan, start, 1 / scale);
          })
          .catch(() => {
            // One missing layer must not silence another, or prevent a later retry.
            this.layers.delete(layer);
          });
      }
    }
  }

  move(gain: number, pan: number) {
    this.gain = gain;
    this.pan = pan;
    for (const { player, level } of this.layers) player.move(gain * level, pan);
  }
}
