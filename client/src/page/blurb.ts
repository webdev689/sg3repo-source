// One foreground speaker per listener. The caller owns the room bus, its master level
// and the suspended state of the context. The same player also runs in Raum's square.
import type { BlurbLine } from '../platform/messages.ts';
import { dialogueVoice } from './delivery.ts';
import { speechRate } from './blurbVoice.ts';

type Utterance = {
  source: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode;
  until: number;
};

const volume = (value: number) => Math.min(1, Math.max(0, value));
const balance = (value: number) => Math.min(1, Math.max(-1, value));

export class BlurbPlayer {
  private readonly audio: BaseAudioContext;
  private readonly bus: AudioNode;
  private current: Utterance | null = null;
  // Resuming a caption or revisiting a crew prompt must not run the entire
  // vocal model again in the input handler. Cap mono speech at 2.2 MiB.
  private readonly recent = new Map<string, AudioBuffer>();
  private seconds = 0;

  private render(line: BlurbLine): AudioBuffer | null {
    const key = JSON.stringify([
      line.speaker,
      line.channel,
      line.duration,
      line.script ?? line.text,
      line.beats,
      line.alias,
    ]);
    const cached = this.recent.get(key);
    if (cached) {
      this.recent.delete(key);
      this.recent.set(key, cached);
      return cached;
    }
    const data = dialogueVoice(line);
    if (!data.length) return null;
    const buffer = this.audio.createBuffer(1, data.length, speechRate);
    buffer.getChannelData(0).set(data);
    this.seconds += buffer.duration;
    this.recent.set(key, buffer);
    while (this.seconds > 12 || this.recent.size > 12) {
      const first = this.recent.entries().next().value;
      if (!first) break;
      this.seconds -= first[1].duration;
      this.recent.delete(first[0]);
    }
    return buffer;
  }

  constructor(audio: BaseAudioContext, bus: AudioNode) {
    this.audio = audio;
    this.bus = bus;
  }

  get active() {
    return !!this.current && this.audio.currentTime < this.current.until;
  }

  play(line: BlurbLine, offset = 0, gain = 1, pan = 0, when = this.audio.currentTime) {
    this.stop(when);
    if (!(line.script ?? line.text).trim() || !Number.isFinite(offset) || offset >= Math.min(12, line.duration)) return;
    const buffer = this.render(line);
    if (!buffer) return;
    this.playBuffer(buffer, offset, gain, pan, when);
  }

  playBuffer(buffer: AudioBuffer, offset: number, gain: number, pan: number, when: number, rate = 1) {
    const audio = this.audio;
    // A long cold line can take several frames on a phone. Seek by any
    // elapsed audio time so the tail does not slip past the caption.
    const start = Math.max(when, audio.currentTime);
    const seek = Math.max(0, offset + (start - when) * rate);
    if (seek >= buffer.duration) return;
    const source = audio.createBufferSource();
    const level = audio.createGain();
    const panner = audio.createStereoPanner();
    source.buffer = buffer;
    if (rate !== 1) source.playbackRate.value = rate;
    source.connect(level);
    level.connect(panner);
    panner.connect(this.bus);
    const until = start + (buffer.duration - seek) / rate;
    panner.pan.setValueAtTime(balance(pan), start);
    level.gain.setValueAtTime(0, start);
    level.gain.setTargetAtTime(volume(gain), start, 0.004);
    this.current = { source, level, pan: panner, until };
    source.onended = () => {
      if (this.current?.source === source) this.current = null;
      source.disconnect();
      level.disconnect();
      panner.disconnect();
    };
    source.start(start, seek);
  }

  move(gain: number, pan: number, when = this.audio.currentTime) {
    const voice = this.current;
    if (!voice || when >= voice.until) return;
    voice.level.gain.setTargetAtTime(volume(gain), when, 0.035);
    voice.pan.pan.setTargetAtTime(balance(pan), when, 0.035);
  }

  stop(when = this.audio.currentTime) {
    const voice = this.current;
    this.current = null;
    if (!voice || when >= voice.until) return;
    voice.level.gain.cancelScheduledValues(when);
    voice.level.gain.setTargetAtTime(0, when, 0.004);
    voice.source.stop(Math.min(voice.until, when + 0.022));
  }
}
