// Attack foley is a short-lived submix on the game's context. The existing score owns music,
// dialogue and recordings. Both use the same moving listener, level rule, effects and mix ceilings.
import type { AttackCue } from '../platform/attackCue.ts';
import type { Reflection, Spot } from '../platform/messages.ts';
import { attackSample } from './attackSound.ts';
import { EffectMixer, wire, type Buses } from './scoreMixer.ts';
import { acoustics } from './shiftAcoustics.ts';
import { MOST_VOICES } from './scoreTables.ts';

const share = (playing: number) => Math.min(8, Math.max(0, MOST_VOICES - playing));

export class AttackMix {
  private readonly effects = new EffectMixer();
  private readonly priority = new WeakMap<AudioBufferSourceNode, number>();
  private readonly audio: BaseAudioContext;
  private readonly buses: Buses;

  constructor(audio: BaseAudioContext, volume: number) {
    this.audio = audio;
    this.buses = wire(audio, volume, 0);
  }

  reflect(mode: Reflection | null): void {
    acoustics(this.buses.wet, mode, this.audio.currentTime);
  }

  volume(level: number): void {
    if (!Number.isFinite(level)) return;
    this.buses.master.gain.setTargetAtTime(Math.min(1, Math.max(0, level)), this.audio.currentTime, 0.015);
    if (level <= 0) this.clear();
  }

  clear(): void {
    this.effects.cut(this.audio, () => true, 0.018);
  }

  // Leave room for the original voices even when this batch contains only a rifle or a fall.
  trim(playing: number, reserve = 0, rank = Infinity): boolean {
    const room = share(playing) - reserve;
    if (room < 0) return false;
    const { active } = this.effects;
    while (active.size > room) {
      let oldest: AudioBufferSourceNode | undefined;
      let least = Infinity;
      for (const src of active.keys()) {
        const priority = this.priority.get(src) ?? 0;
        if (priority < least) {
          least = priority;
          oldest = src;
        }
      }
      if (!oldest || least > rank) return false;
      this.effects.cut(this.audio, (_name, voice) => voice.src === oldest, 0.012);
    }
    return true;
  }

  play(name: string, cue: AttackCue, playing: number, spot?: Spot, gain = 1): void {
    const { actor, move, phase, variation, priority } = cue;
    const { effects, audio } = this;
    if (phase === 'stop') {
      // Do not retract a hit that has landed. Only the tell and physical restraint can be broken.
      effects.cut(
        audio,
        (effect, voice) => voice.actor === actor && (effect.endsWith('.wind') || effect.endsWith('.held')),
        0.018,
      );
      return;
    }
    if (phase === 'strike')
      effects.cut(audio, (effect, voice) => voice.actor === actor && effect.endsWith('.wind'), 0.017);
    if (!spot || !gain || !this.trim(playing, 1, priority)) return;
    const sample = attackSample(audio, move, phase, variation);
    const t = audio.currentTime + 0.004;
    effects.admit(audio, this.buses, '', null, name, 0, { ...sample, at: spot, actor, gain: sample.gain * gain }, t);
    for (const src of effects.active.keys()) if (!this.priority.has(src)) this.priority.set(src, priority);
  }
}
