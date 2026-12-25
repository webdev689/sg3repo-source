// One foreground speaker per listener. The caller owns the room bus, its master level
// and the suspended state of the context. The same player also runs in Raum's square.
import type { BlurbLine } from '../platform/messages.ts';
import { speechRate } from '../speech/blurbVoice.ts';
import { dialogueVoice } from '../speech/delivery.ts';
import type { AskVoice } from './soundThread.ts';

type Utterance = {
  source: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode;
  until: number;
};
/** A line whose voice is on its way: how it is heard as it starts, and when its caption ends. */
type Awaited = { gain: number; pan: number; readonly until: number };

/** A line no one hears, which starts the speech's thread. Its answer says that the thread's code has come and runs. */
const FIRST: BlurbLine = { speaker: 'Venn', text: 'Four.', channel: 'radio', duration: 0.5 };
const volume = (value: number) => Math.min(1, Math.max(0, value));
const balance = (value: number) => Math.min(1, Math.max(-1, value));

export class BlurbPlayer {
  private readonly audio: BaseAudioContext;
  private readonly bus: AudioNode;
  /** The thread that makes the lines, as a long one takes the page several frames. The page makes them itself until
   *  the thread has answered once, so no line waits for its code to come. */
  private ask: AskVoice | undefined;
  private current: Utterance | null = null;
  private awaited: Awaited | null = null;
  // Resuming a caption or revisiting a crew prompt must not run the entire
  // vocal model again in the input handler. Cap mono speech at 2.2 MiB.
  private readonly recent = new Map<string, AudioBuffer>();
  private seconds = 0;

  /** The line `key` names, where it is kept. */
  private kept(key: string): AudioBuffer | undefined {
    const cached = this.recent.get(key);
    if (cached) {
      this.recent.delete(key);
      this.recent.set(key, cached);
    }
    return cached;
  }

  private keep(key: string, data: Float32Array): AudioBuffer | null {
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

  constructor(audio: BaseAudioContext, bus: AudioNode, ask?: AskVoice) {
    this.audio = audio;
    this.bus = bus;
    void ask?.(FIRST).then(
      () => (this.ask = ask),
      () => undefined,
    );
  }

  /** Whether a line is being said, or its voice is on its way. */
  get active() {
    const line = this.current ?? this.awaited;
    return !!line && this.audio.currentTime < line.until;
  }

  play(line: BlurbLine, offset = 0, gain = 1, pan = 0, when = this.audio.currentTime) {
    this.stop(when);
    if (!(line.script ?? line.text).trim() || !Number.isFinite(offset) || offset >= Math.min(12, line.duration)) return;
    const { speaker, channel, duration, script, text, beats, alias } = line;
    const key = JSON.stringify([speaker, channel, duration, script ?? text, beats, alias]);
    const say = (buffer: AudioBuffer | null, now: { gain: number; pan: number }) => {
      if (buffer) this.playBuffer(buffer, offset, now.gain, now.pan, when);
    };
    const kept = this.kept(key);
    if (kept || !this.ask) return say(kept ?? this.keep(key, dialogueVoice(line)), { gain, pan });
    const awaited: Awaited = { gain, pan, until: when + Math.min(12, duration) - offset };
    this.awaited = awaited;
    void this.ask(line)
      .catch(() => dialogueVoice(line))
      .then((data) => {
        const buffer = this.kept(key) ?? this.keep(key, data);
        // Stopped, or another line is being said by now.
        if (this.awaited !== awaited) return;
        this.awaited = null;
        say(buffer, awaited);
      });
  }

  playBuffer(buffer: AudioBuffer, offset: number, gain: number, pan: number, when: number, rate = 1) {
    const audio = this.audio;
    // A long cold line takes a while to make. Seek by any elapsed
    // audio time so the tail does not slip past the caption.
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
    if (this.awaited) [this.awaited.gain, this.awaited.pan] = [gain, pan];
    const voice = this.current;
    if (!voice || when >= voice.until) return;
    voice.level.gain.setTargetAtTime(volume(gain), when, 0.035);
    voice.pan.pan.setTargetAtTime(balance(pan), when, 0.035);
  }

  stop(when = this.audio.currentTime) {
    const voice = this.current;
    this.current = this.awaited = null;
    if (!voice || when >= voice.until) return;
    voice.level.gain.cancelScheduledValues(when);
    voice.level.gain.setTargetAtTime(0, when, 0.004);
    voice.source.stop(Math.min(voice.until, when + 0.022));
  }
}
