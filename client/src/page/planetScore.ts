// A planet's own music, as it is played: the parts the music's thread composes, one after another without end, in
// layers the game brings in and out as a mission goes. The quiet, a place that is held, the fight and the wait for the
// way out are all one piece of music, so moving between them never starts it over.
import type { FromMusic } from '../music/composer.ts';
import type { Layer } from '../music/compose.ts';
import type { Part } from '../music/render.ts';
import { RATE, type Stereo } from '../music/sound.ts';
import { type Sting, STINGS } from '../music/stings.ts';
import type { Mood, PlanetMusic } from '../platform/planetMusic.ts';
import type { AskMusic } from './soundThread.ts';
import { gainOn, link } from './scoreMixer.ts';

/** How much of each layer a mood is made of. */
// prettier-ignore
export const MOODS: Readonly<Record<Mood, Readonly<Record<Layer, number>>>> = {
  calm: { bed: 1, tune: 1, pulse: 0, fight: 0, last: 0 },
  near: { bed: 0.92, tune: 0.73, pulse: 0.78, fight: 0, last: 0 },
  fight: { bed: 0.62, tune: 0, pulse: 0.57, fight: 1, last: 0 },
  last: { bed: 0.52, tune: 0, pulse: 0.4, fight: 1, last: 1 },
};
/** How fast a layer comes in and how slowly it goes, seconds: a fight rises within a bar, and dies away. */
const COMES = 0.35;
const GOES = 1.5;
/** How many parts are ready past the one that plays. */
const AHEAD = 2;

export const isSting = (name: string): name is Sting => (STINGS as readonly string[]).includes(name);

export class PlanetScore {
  private readonly audio: BaseAudioContext;
  private readonly bus: AudioNode;
  private readonly ask: AskMusic;
  private readonly changed: () => void;
  private planet: PlanetMusic | null = null;
  /** Tells what was asked for this planet from what was asked for the last. */
  private turn = 0;
  private parts = new Map<number, Part>();
  private stings: Readonly<Partial<Record<Sting, Stereo>>> | undefined;
  private readonly buffers = new Map<Sting, AudioBuffer>();
  private wanted = 0;
  private work: Promise<unknown> = Promise.resolve();
  /** What is heard of it: the whole, each layer, and what plays or waits to. */
  private out: GainNode | null = null;
  private layers: Partial<Record<Layer, GainNode>> = {};
  private readonly playing = new Set<AudioScheduledSourceNode>();
  /** When the next part comes in, and which it is; and a bar and a beat of it, in seconds. */
  private begins = 0;
  private next = 0;
  private beat = 0;
  private mood: Mood | null = null;
  private fightUp = 0;
  private failed = false;

  /** `changed` is told once there is music to play, or there will be none. */
  constructor(audio: BaseAudioContext, bus: AudioNode, ask: AskMusic, changed: () => void) {
    [this.audio, this.bus, this.ask, this.changed] = [audio, bus, ask, changed];
  }

  /** Whether the planet's first part is there to play, and more to come. */
  get ready(): boolean {
    return this.beat > 0 && !this.failed;
  }
  /** Whether its first part is on its way. */
  get making(): boolean {
    return !!this.planet && !this.ready && !this.failed;
  }
  /** What a hard blow lifts, as it lifts a fight's drums. */
  get lead(): { gain: GainNode; base: number; settled: number } | null {
    const gain = this.layers.fight;
    const base = this.mood && MOODS[this.mood].fight;
    return gain && base ? { gain, base, settled: this.fightUp } : null;
  }

  /** The mission is on `planet`, whose music is made from now on; or there is none any more. */
  open(planet: PlanetMusic | null): void {
    const { planet: now } = this;
    if (planet?.id === now?.id && planet?.ground === now?.ground && planet?.seed === now?.seed) return;
    this.stop(0.6);
    this.planet = planet;
    this.turn++;
    this.work = Promise.resolve();
    this.parts = new Map();
    this.buffers.clear();
    [this.stings, this.wanted, this.next, this.beat] = [undefined, 0, 0, 0];
    this.failed = false;
    if (!planet) return;
    this.nextPart();
    this.want({ ask: 'stings' });
    // An offline clock waits for nothing: all that will be heard is made before it starts.
    const seconds = 'length' in this.audio ? Number(this.audio.length) / this.audio.sampleRate : 0,
      parts = seconds ? Math.ceil(seconds / 8) + 1 : AHEAD;
    while (this.wanted < parts) this.nextPart();
  }

  /** Keep the way out on the same clock as the other four layers. Waiting to write it until the call leaves the
   *  current part and both queued parts without it, even though the mix has already brought it up. */
  private nextPart(): void {
    this.want({ ask: 'part', index: this.wanted++, last: true });
  }

  private want(what: { ask: 'stings' } | { ask: 'part'; index: number; last: boolean }): void {
    const { planet, turn } = this;
    if (!planet) return;
    const answered = this.ask({ turn, planet, ...what }).then(
      (said) => this.heard(said),
      (error: unknown) => {
        if (turn !== this.turn || this.failed) return;
        console.warn('The planet has no music of its own:', error);
        this.failed = true;
        this.changed();
      },
    );
    // Only wait for the current visit. Never keep a nested array of every answer for a long mission.
    this.work = Promise.all([this.work, answered]).then(() => undefined);
  }
  private heard(said: FromMusic): void {
    if (said.turn !== this.turn || this.failed) return;
    if ('stings' in said) {
      this.stings = said.stings;
      return;
    }
    if (said.part.index < this.next) return;
    this.parts.set(said.part.index, said.part);
    // A later part may arrive first when cached work and a cold start overlap.
    if (!this.ready && said.part.index !== this.next) return;
    const first = !this.ready;
    this.beat = said.part.seconds / 16;
    if (first) this.changed();
    else this.lay();
  }
  /** Everything asked for so far is made. */
  settled(): Promise<unknown> {
    return this.work;
  }

  /** Plays on in `mood` from the time `t`, `level` times as loud as it was made; from its next part where it is new. */
  play(mood: Mood, t: number, level: number): void {
    if (!this.ready) return;
    const fresh = !this.out;
    if (!this.out) {
      this.out = gainOn(this.audio, 0, this.bus);
      this.out.gain.setValueAtTime(0, t);
      this.begins = t;
      this.layers = {};
      while (this.wanted < this.next + AHEAD) this.nextPart();
    }
    this.out.gain.setTargetAtTime(level, t, fresh ? 0.4 : 0.6);
    // A layer comes in on the beat and goes in its own time.
    const when = fresh ? t : this.onBeat(t),
      now = MOODS[mood],
      was = this.mood ? MOODS[this.mood] : null;
    if (fresh) this.fightUp = t;
    else if (now.fight && !was?.fight) this.fightUp = when + 3 * COMES;
    for (const layer of Object.keys(now) as Layer[]) {
      const gain = (this.layers[layer] ??= gainOn(this.audio, fresh ? now[layer] : 0, this.out)).gain;
      if (fresh || now[layer] === was?.[layer]) continue;
      const rises = now[layer] > (was?.[layer] ?? 0);
      // Don't leave a scheduled rise from an approach playing after a rapid return to combat.
      // Let the melody leave quickly when the horn takes its place; bed and drums keep their tails.
      const easing = layer === 'tune' && !now.tune ? 0.56 : layer === 'pulse' ? 0.85 : GOES;
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(now[layer], rises ? when : t, rises ? COMES : easing);
    }
    this.mood = mood;
    this.lay();
  }

  /** The first beat of the music at or after `t`, or half of one where that is nearer; `t` itself while none plays. */
  onBeat(t: number): number {
    const half = this.beat / 2;
    return this.out && half ? this.begins - Math.floor((this.begins - t) / half + 1e-6) * half : t;
  }

  /** Puts every part that has come in its place, each as the one before it ends. */
  private lay(): void {
    for (let part = this.parts.get(this.next); this.out && part; part = this.parts.get(this.next)) {
      const { currentTime } = this.audio,
        bar = 4 * this.beat;
      // One that came late waits for the next bar.
      if (this.begins < currentTime) this.begins += Math.ceil((currentTime + 0.02 - this.begins) / bar) * bar;
      for (const [layer, sound] of Object.entries(part.layers) as [Layer, Stereo | null][])
        if (sound)
          this.sound(this.audioOf(sound), (this.layers[layer] ??= gainOn(this.audio, 0, this.out)), this.begins);
      this.mark(this.begins);
      this.parts.delete(this.next++);
      this.begins += part.seconds;
    }
  }
  private sound(buffer: AudioBuffer, to: AudioNode, when: number): AudioBufferSourceNode {
    const src = link(this.audio.createBufferSource(), to);
    src.buffer = buffer;
    this.playing.add(src);
    src.onended = () => {
      src.disconnect();
      this.playing.delete(src);
    };
    src.start(when);
    return src;
  }
  /** Asks for another part as this one, at `when`, begins: a sound of nothing ends there. */
  private mark(when: number): void {
    if (this.wanted > this.next + AHEAD) return;
    const { out } = this,
      nothing = this.sound(this.audio.createBuffer(1, 1, RATE), this.bus, when);
    nothing.onended = () => {
      nothing.disconnect();
      this.playing.delete(nothing);
      if (out && out === this.out && !this.failed) this.nextPart();
    };
  }
  private audioOf(sound: Stereo): AudioBuffer {
    const buffer = this.audio.createBuffer(2, sound[0].length, RATE);
    for (const [side, wave] of sound.entries()) buffer.getChannelData(side).set(wave);
    return buffer;
  }

  /** The sting `name`, once it is made. */
  sting(name: Sting): AudioBuffer | undefined {
    const sound = this.stings?.[name];
    if (!sound) return undefined;
    let buffer = this.buffers.get(name);
    if (!buffer) this.buffers.set(name, (buffer = this.audioOf(sound)));
    return buffer;
  }

  /** Lets it die away over `fade` seconds. The next play goes on from the part after. */
  stop(fade: number): void {
    const { out, audio } = this;
    if (!out) return;
    const t = audio.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0, t, fade / 3);
    for (const src of this.playing) src.stop(t + fade + 0.05);
    this.playing.clear();
    [this.out, this.layers, this.mood] = [null, {}, null];
  }
}
