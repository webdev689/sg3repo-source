import type { RescueSound } from '../platform/soundSaid.ts';
import type { AudioBank, LoadAudio } from './audioBank.ts';
import { decodeClips } from './clips.ts';
import { CLIPS, type Clips, printRescue, type Print, rescueRate } from './rescueFoley.ts';
import { type Buses, type Voice, gainOn, link, release } from './scoreMixer.ts';

interface Playing extends Voice {
  pan: AudioParam;
}
type Phase = RescueSound['phase'];
type Position = RescueSound['wire'];
const loops = new Set<Print>(['wire', 'find', 'carry', 'aid']);
const prepare: Partial<Record<Phase, Print[]>> = {
  find: ['lift', 'carry'],
  carry: ['lower', 'blast', 'scatter'],
  blast: ['aid', 'revive'],
};

/** Each contact can fall back independently. Hale's breath keeps its own recording. */
export async function rescueClips(
  audio: Pick<BaseAudioContext, 'decodeAudioData'>,
  load: LoadAudio,
  bank: Pick<AudioBank, 'buffer'>,
): Promise<Clips> {
  const clips: Clips = {};
  const ids = Object.keys(CLIPS) as (keyof Clips)[];
  await Promise.all(
    ids.map(async (id) => {
      const sample = id === 'dialogue.breath' ? undefined : await bank.buffer('sfx/' + id).catch(() => undefined);
      if (sample) {
        const { buffer } = sample;
        clips[id] = { wave: buffer.getChannelData(0), rate: buffer.sampleRate, approved: true };
      } else {
        const fallback = (await decodeClips(audio, load, [id]))[id];
        if (fallback) clips[id] = fallback;
      }
    }),
  );
  return clips;
}

/** The hull breach's level: still the mission's loudest sound, and no longer 12 dB over a grenade. */
const BLAST = 0.4;

// Suspending the page's context holds all stems at exactly the same sample.
export class RescueMix {
  private readonly audio: BaseAudioContext;
  private readonly buses: Buses;
  private readonly prints = new Map<Print, AudioBuffer>();
  private readonly playing = new Map<Print, Playing>();
  private phase: Phase | null = null;
  private age = 0;
  private epoch = 0;
  private clips: Clips | null = null;

  /** The rescue is silent until `clips` are in, then joins each print where the pose has come to. */
  constructor(audio: BaseAudioContext, buses: Buses, clips: Promise<Clips>) {
    this.audio = audio;
    this.buses = buses;
    void clips.then((ready) => (this.clips = ready));
  }

  follow(cue: RescueSound | null): void {
    const now = this.audio.currentTime;
    if (!cue || !Number.isFinite(cue.age) || cue.age < 0) {
      this.cut(now);
      this.room(now, null);
      this.phase = null;
      this.prints.clear();
      return;
    }
    const { phase, age, wire, body } = cue;
    const changed = phase !== this.phase;
    const rewind = !changed && age < this.age;
    // Seek forward if a tab fell behind the game. Never replay an impact
    // because the renderer spent a few frames catching up to the audio.
    const late = !changed && age - (now - this.epoch) > 0.14;
    const live = phase === 'find' || phase === 'lift' || phase === 'carry' || phase === 'lower';
    const breached = phase === 'aid' || phase === 'revive' || phase === 'loss';
    if (changed || rewind || late) {
      const keep = breached ? 'aid' : live && phase !== 'find' ? 'wire' : undefined;
      this.cut(now, keep);
      if (phase === 'blast' || this.phase === 'blast') this.room(now, cue);
      this.phase = phase;
      this.epoch = now - age;
    }
    this.age = age;
    if (live) this.play('wire', wire);
    if (phase === 'blast') {
      this.play('blast', { pan: wire.pan * 0.66, gain: BLAST });
      this.play('scatter', { pan: -0.47, gain: BLAST });
    } else if (breached) {
      this.play('aid', wire);
      if (phase === 'revive') this.play('revive', body);
    } else this.play(phase, body);
    // Build at most one upcoming print per pose update, ahead of contact.
    if (!changed) {
      const next = prepare[phase]?.find((name) => !this.prints.has(name));
      if (next && this.clips) this.buffer(next, this.clips);
    }
  }

  private cut(now: number, keep?: Print) {
    for (const [name, voice] of this.playing) {
      if (name === keep) continue;
      release(voice, now, name === 'wire' ? 0.045 : 0.027);
      this.playing.delete(name);
    }
  }

  private room(now: number, cue: RescueSound | null) {
    const trim = this.buses.environment.gain;
    trim.cancelScheduledValues(now);
    if (cue?.phase === 'blast') {
      trim.setTargetAtTime(0.045, now + Math.max(0, 0.52 - cue.age), 0.014);
      trim.setTargetAtTime(0.65, now + Math.max(0, 2.37 - cue.age), 0.54);
    } else trim.setTargetAtTime(1, now, 0.47);
  }

  private buffer(name: Print, clips: Clips) {
    const ready = this.prints.get(name);
    if (ready) return ready;
    const pcm = printRescue(name, clips);
    const buffer = this.audio.createBuffer(1, pcm.length, rescueRate);
    buffer.getChannelData(0).set(pcm);
    this.prints.set(name, buffer);
    return buffer;
  }

  private play(name: Print, position: Position) {
    const audio = this.audio;
    const old = this.playing.get(name);
    const level = Math.SQRT2 * position.gain;
    if (old) {
      old.pan.setTargetAtTime(position.pan, audio.currentTime, 0.035);
      old.gain.gain.setTargetAtTime(level, audio.currentTime, 0.035);
      return;
    }
    if (!this.clips) return;
    const buffer = this.buffer(name, this.clips);
    const start = audio.currentTime;
    const offset = start - this.epoch;
    const loop = loops.has(name);
    if (!loop && offset >= buffer.duration) return;
    const gain = gainOn(audio, 0, this.buses.field);
    const panner = link(audio.createStereoPanner(), gain);
    const src = link(audio.createBufferSource(), panner);
    src.buffer = buffer;
    src.loop = loop;
    panner.pan.value = position.pan;
    gain.gain.setTargetAtTime(level, start, 0.006);
    src.onended = () => {
      src.disconnect();
      panner.disconnect();
      gain.disconnect();
    };
    src.start(start, Math.max(0, offset) % buffer.duration);
    this.playing.set(name, { src, gain, pan: panner.pan });
  }
}
