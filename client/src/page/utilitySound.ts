// The controlled actor's utility sounds. Prepare on equip and send the actual action edges,
// including supply only after a confirmed refill. A cancelled action has no timed follow-ups here.
import { fetchAudio, retryAudio, type LoadAudio } from './audioBank.ts';
import { gainOn, link, release, type Buses, type Voice } from './scoreMixer.ts';
import { effectGain, levelOf } from './soundMeasure.ts';
import type { ArtName } from '../platform/art.ts';
import { soundOf } from '../platform/soundSheet.ts';

const takes = {
  repairTool: ['start', 'run', 'stop'],
  ammoCrate: ['unclip', 'supply', 'ready'],
} as const;
type Take = (typeof takes)[keyof typeof takes][number];
/** The owner's pick for a take, by the sheet, if it has one. A pick for the start is the tool running, in a loop. */
const pickOf = (name: Take) => soundOf('utility.' + name).recording;
const fileOf = (name: Take) => (pickOf(name) ? `freesound/${pickOf(name)}` : `mission/utility/${name}`) as ArtName;

export class UtilitySound {
  private readonly audio: BaseAudioContext;
  private readonly bus: GainNode;
  private readonly load: LoadAudio;
  private readonly cache = new Map<Take, Promise<AudioBuffer>>();
  private readonly playing = new Set<Voice>();
  private generation = 0;
  private driving = false;

  constructor(audio: BaseAudioContext, buses: Pick<Buses, 'dry'>, load: LoadAudio = fetchAudio) {
    this.audio = audio;
    this.bus = buses.dry;
    this.load = load;
  }

  private take(name: Take) {
    let task = this.cache.get(name);
    if (!task) {
      task = retryAudio(async () => this.audio.decodeAudioData(await this.load(fileOf(name))), true);
      this.cache.set(name, task);
      void task.catch(() => this.cache.delete(name));
    }
    return task;
  }

  async prepare(item: keyof typeof takes) {
    await Promise.all(takes[item].map((name) => this.take(name)));
  }

  /** Also invalidates delayed decodes on a pause, an interruption or a change of actor. */
  stop() {
    this.generation++;
    this.driving = false;
    for (const voice of this.playing) release(voice, this.audio.currentTime, 0.016);
    this.playing.clear();
  }

  async trigger(name: Exclude<Take, 'run'>) {
    const motor = name === 'start' || name === 'stop';
    if (motor && this.driving === (name === 'start')) return;
    if (motor || this.driving || name === 'unclip') this.stop();
    const ticket = ++this.generation;
    const when = this.audio.currentTime + 0.004;
    this.driving = name === 'start';
    try {
      if (name === 'start') {
        if (pickOf('start')) {
          const run = await this.take('start');
          if (ticket !== this.generation) return;
          const gain = effectGain('utility.start', { buffer: run, gain: 1 });
          return void this.play(run, gain, Math.max(when, this.audio.currentTime + 0.002), 0, true);
        }
        const [start, loop] = await Promise.all([this.take('start'), this.take('run')]);
        if (ticket !== this.generation) return;
        // Start and run are contiguous. The two sides of the seam need the same measured gain.
        const level = Math.min(levelOf(start), levelOf(loop));
        const gain = effectGain('utility.start', { buffer: start, gain: 1, level });
        const now = Math.max(when, this.audio.currentTime + 0.002);
        const seam = when + start.duration;
        if (now < seam) this.play(start, gain, now, now - when);
        this.play(loop, gain, Math.max(seam, now), Math.max(0, now - seam) % loop.duration, true);
        return;
      }
      const buffer = await this.take(name);
      if (ticket !== this.generation || this.audio.currentTime - when > 0.12) return;
      const gain = effectGain('utility.' + name, { buffer, gain: 1 });
      const onset = Math.max(when, this.audio.currentTime + 0.002);
      const volume = this.play(buffer, gain, onset);
      if (name === 'stop') {
        volume.setValueAtTime(0, onset);
        volume.linearRampToValueAtTime(gain, onset + 0.015);
      }
    } catch (error) {
      if (ticket === this.generation) this.stop();
      throw error;
    }
  }

  private play(buffer: AudioBuffer, level: number, onset: number, offset = 0, loop = false) {
    const gain = gainOn(this.audio, level, this.bus);
    const src = link(this.audio.createBufferSource(), gain);
    const voice = { src, gain };
    src.buffer = buffer;
    src.loop = loop;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      this.playing.delete(voice);
    };
    this.playing.add(voice);
    src.start(onset, offset);
    return gain.gain;
  }
}
