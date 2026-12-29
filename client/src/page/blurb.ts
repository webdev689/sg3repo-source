// One foreground speaker per listener. The caller owns the room bus, its master level
// and the suspended state of the context. The same player also runs in Raum's square.
import { timeline } from '../platform/directions.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { speechRate } from '../speech/blurbVoice.ts';
import { dialogueVoice } from '../speech/delivery.ts';
import { transmission, voicePath, wallCutoff } from './voiceAcoustics.ts';
import type { AskVoice } from './soundThread.ts';

type Utterance = {
  path: ReturnType<typeof voicePath>;
  source: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode;
  start: number;
  until: number;
};
/** A line whose voice is on its way: how it is heard as it starts, and when its caption ends. */
type Awaited = {
  readonly line: BlurbLine;
  readonly key: string;
  readonly offset: number;
  readonly when: number;
  readonly until: number;
  gain: number;
  pan: number;
};

/** A line no one hears, which starts the speech's thread. Its answer says that the thread's code has come and runs. */
const FIRST: BlurbLine = { speaker: 'Venn', text: 'Four.', channel: 'radio', duration: 0.5 };
export const voiceGain = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
const balance = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0);

export class BlurbPlayer {
  private readonly audio: BaseAudioContext;
  private readonly bus: AudioNode;
  /** The thread that makes the lines, as a long one takes the page several frames. The page makes them itself until
   *  the thread has answered once, so no line waits for its code to come. */
  private ask: AskVoice | undefined;
  private current: Utterance | null = null;
  private obstruction = 0;
  private awaited: Awaited | null = null;
  private readonly making = new Set<string>();
  // Resuming a caption or revisiting a crew prompt must not run the entire
  // vocal model again in the input handler. Cap mono speech at 2.2 MiB.
  private readonly recent = new Map<string, AudioBuffer>();
  private samples = 0;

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
    this.samples += data.length;
    this.recent.set(key, buffer);
    while (this.samples > 12 * speechRate || this.recent.size > 12) {
      const first = this.recent.entries().next().value;
      if (!first) break;
      this.samples -= Math.round(first[1].duration * speechRate);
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

  /** The mix ducks for what reaches the listener, including the travel through a wall. */
  get through() {
    return transmission(this.obstruction);
  }

  play(line: BlurbLine | null, offset = 0, gain = 1, pan = 0, when = this.audio.currentTime) {
    if (!Number.isFinite(when)) return;
    this.stop(when);
    if (
      !line ||
      this.audio.state === 'closed' ||
      offset < 0 ||
      !Number.isFinite(line.duration) ||
      line.duration <= 0 ||
      !(line.script ?? line.text).trim() ||
      !Number.isFinite(offset) ||
      offset >= Math.min(12, line.duration)
    )
      return;
    const { speaker, channel, duration, script, text, beats, alias, mood, identity, take } = line;
    // The effects bus owns an isolated direction. A silent placeholder should never duck the mix.
    if (
      script?.includes('*') &&
      !timeline(script, alias || 'Four', Math.min(12, duration)).some((beat) => beat.kind !== 'fx')
    )
      return;
    // The worker makes a dry voice. A doorway, a wall or radio loss changes only the listening path.
    this.obstruction = line.channel === 'near' ? (line.obstruction ?? 0) : 0;
    const key = JSON.stringify([
      speaker,
      identity,
      channel,
      duration,
      script ?? text,
      !!script,
      beats,
      alias,
      mood,
      take,
    ]);
    const kept = this.kept(key);
    if (kept || !this.ask) {
      const buffer = kept ?? this.keep(key, dialogueVoice(line));
      if (buffer) this.playBuffer(buffer, offset, gain, pan, when, 1, line, this.obstruction);
      return;
    }
    this.awaited = { line, key, offset, when, gain, pan, until: when + Math.min(12, duration) - offset };
    this.request();
  }

  // One worker makes takes serially. Limit it to the current job and one handoff.
  // While both are busy only the latest caption waits, and a seek reuses the original job.
  private request() {
    const next = this.awaited;
    if (!this.ask || !next || this.making.has(next.key) || this.making.size >= 2) return;
    this.making.add(next.key);
    void this.ask(next.line).then(
      (data) => this.answer(next.key, data),
      () => this.answer(next.key),
    );
  }

  private answer(key: string, data?: Float32Array) {
    this.making.delete(key);
    const next = this.awaited;
    if (!next) return;
    if (this.audio.state === 'closed' || this.audio.currentTime >= next.until) {
      this.awaited = null;
      return;
    }
    if (next.key !== key) return this.request();
    this.awaited = null;
    // A failed worker only costs the page a fallback render if the line is still wanted.
    const { line, offset, gain, pan, when } = next;
    const length = Math.round(Math.min(12, line.duration) * speechRate);
    const buffer = this.keep(key, data?.length === length ? data : dialogueVoice(line));
    if (buffer) this.playBuffer(buffer, offset, gain, pan, when, 1, line, this.obstruction);
  }

  playBuffer(
    buffer: AudioBuffer,
    offset: number,
    gain: number,
    pan: number,
    when: number,
    rate = 1,
    line?: BlurbLine,
    obstruction = line?.obstruction ?? 0,
  ) {
    const audio = this.audio;
    if (
      audio.state === 'closed' ||
      !Number.isFinite(when) ||
      !Number.isFinite(offset) ||
      offset < 0 ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      offset + Math.max(0, audio.currentTime - when) * rate >= buffer.duration
    )
      return;
    this.stop(when);
    const source = audio.createBufferSource();
    const level = audio.createGain();
    const panner = audio.createStereoPanner();
    source.buffer = buffer;
    if (rate !== 1) source.playbackRate.value = rate;
    this.obstruction = line?.channel === 'near' ? obstruction : 0;
    const path = voicePath(audio, source, level, line, this.obstruction);
    // A cold line and the first impulse in a room can both take time to make.
    // Seek once both are ready so neither shifts speech past the caption.
    const start = Math.max(when, audio.currentTime);
    const seek = Math.max(0, offset + (start - when) * rate);
    if (seek >= buffer.duration) {
      source.disconnect();
      path.disconnect();
      return;
    }
    const until = start + (buffer.duration - seek) / rate;
    path.begin(start, seek, until, rate);
    level.connect(panner);
    panner.connect(this.bus);
    panner.pan.setValueAtTime(balance(pan), start);
    level.gain.value = 0;
    level.gain.setValueAtTime(0, start);
    level.gain.setTargetAtTime(voiceGain(gain) * this.through, start, 0.004);
    this.current = { source, level, pan: panner, start, until, path };
    source.onended = () => {
      if (this.current?.source === source) {
        this.current = null;
        this.obstruction = 0;
      }
      source.disconnect();
      path.disconnect();
      level.disconnect();
      panner.disconnect();
    };
    source.start(start, seek);
  }

  move(gain: number, pan: number, when = this.audio.currentTime, obstruction?: number) {
    if (!Number.isFinite(when) || !this.active) return;
    const voice = this.current;
    if (voice && when >= voice.until) return;
    if (
      obstruction !== undefined &&
      obstruction !== this.obstruction &&
      (this.awaited?.line.channel === 'near' || voice?.path.wall)
    ) {
      this.obstruction = obstruction;
      const cutoff = Math.min(wallCutoff(obstruction), this.audio.sampleRate / 2);
      if (voice && when < voice.start) voice.path.wall?.setValueAtTime(cutoff, voice.start);
      else voice?.path.wall?.setTargetAtTime(cutoff, when, 0.035);
    }
    if (this.awaited) [this.awaited.gain, this.awaited.pan] = [gain, pan];
    if (!voice) return;
    const level = voice.level.gain;
    if (when < voice.start) {
      // A planned hit may be seconds away. Replace its original onset position and gain.
      level.cancelScheduledValues(voice.start);
      level.setValueAtTime(0, voice.start);
      level.setTargetAtTime(voiceGain(gain) * this.through, voice.start, 0.004);
      voice.pan.pan.setValueAtTime(balance(pan), voice.start);
    } else {
      level.setTargetAtTime(voiceGain(gain) * this.through, when, 0.035);
      voice.pan.pan.setTargetAtTime(balance(pan), when, 0.035);
    }
  }

  stop(when = this.audio.currentTime) {
    const voice = this.current;
    this.current = this.awaited = null;
    this.obstruction = 0;
    when = Number.isFinite(when) ? Math.max(this.audio.currentTime, when) : this.audio.currentTime;
    if (!voice || when >= voice.until) return;
    voice.level.gain.cancelScheduledValues(when);
    if (when < voice.start) {
      voice.source.stop(when);
      return;
    }
    voice.level.gain.setTargetAtTime(0, when, 0.004);
    const end = Math.min(voice.until, when + 0.022);
    voice.level.gain.setValueAtTime(0, end);
    voice.source.stop(end);
  }
}
