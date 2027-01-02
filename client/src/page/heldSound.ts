// The sounds that go on for as long as what makes them: an engine, the road under it, the Axis overhead. The game says
// each tick which there are, how loud and how fast; each fades in where it is new, follows, and fades out once it is
// left out, so none is ever left running.
import type { HeldSound } from '../platform/strikeSounds.ts';
import { selected, soundOf } from '../platform/soundSheet.ts';
import type { AudioBank } from './audioBank.ts';
import { busOfHeld, gainOn, link, release, type Buses, type Voice } from './scoreMixer.ts';
import { effectGain } from './soundMeasure.ts';
import { builtLoop } from './vehicleLoops.ts';

/** The seconds of a recording's end that are blended into its start, so its loop has no seam. */
const SEAM = 0.12;
/** How fast each follows what it is told, seconds. */
const FOLLOW = 0.06;
// The Axis and pursuit sustain these one-shots. Blend their release into the next attack.
const SUSTAINED = new Set(['hullFlex', 'hatchDrag', 'axis.wave']);

interface Held extends Voice {
  readonly buffer: AudioBuffer;
  readonly pan: AudioParam;
  readonly rate: AudioParam;
  readonly cut: BiquadFilterNode | null;
}

const loops = new WeakMap<AudioBuffer, AudioBuffer>();
/** `pcm` less its last SEAM, which plays under its first as that fades in. */
export function seamless(audio: Pick<BaseAudioContext, 'createBuffer'>, pcm: AudioBuffer): AudioBuffer {
  const known = loops.get(pcm);
  if (known) return known;
  const seam = Math.min(Math.floor(pcm.length / 4), Math.round(SEAM * pcm.sampleRate));
  const length = pcm.length - seam;
  const loop = audio.createBuffer(pcm.numberOfChannels, length, pcm.sampleRate);
  for (let side = 0; side < pcm.numberOfChannels; side++) {
    const [from, to] = [pcm.getChannelData(side), loop.getChannelData(side)];
    to.set(from.subarray(0, length));
    for (let i = 0; i < seam; i++) {
      const turn = (i / seam) * (Math.PI / 2);
      to[i] = from[i]! * Math.sin(turn) + from[length + i]! * Math.cos(turn);
    }
  }
  loops.set(pcm, loop);
  return loop;
}

/** The close loop runs through every shot of the pursuit. Leave the turret, warning and cannon alone.
 *  With the music down, or when the Panther is driven elsewhere, the full motor is heard. */
export function underMusic(sounds: readonly HeldSound[], music: number): readonly HeldSound[] {
  if (!music) return sounds;
  return sounds.map((sound) => {
    const part = sound.voice === 'drive.motor' ? 0.58 : sound.voice === 'drive.ground' ? 0.4 : 0;
    return part ? { ...sound, gain: sound.gain * (1 - part * music) } : sound;
  });
}

export class HeldSounds {
  private readonly playing = new Map<string, Held>();

  follow(
    audio: BaseAudioContext,
    bank: Pick<AudioBank, 'peek'>,
    buses: Pick<Buses, 'motors' | 'roomBus' | 'axis'>,
    sounds: readonly HeldSound[],
  ): void {
    const t = audio.currentTime + 0.004;
    for (const [id, held] of this.playing) {
      if (sounds.some((sound) => sound.id === id)) continue;
      release(held, t, 0.25);
      this.playing.delete(id);
    }
    for (const { id, voice, gain, pan, rate, cut, bus } of sounds) {
      const { recording, rate: own = 1 } = soundOf(voice);
      const choice = selected(voice);
      const sample =
        (choice ? bank.peek(choice) : undefined) ?? (recording ? bank.peek(recording) : builtLoop(audio, voice));
      // One still loading joins as soon as it is ready.
      if (!sample) continue;
      const level = effectGain(voice, sample) * gain;
      const speed = sample.rate * (sample.approved ? 1 : own) * rate;
      let held = this.playing.get(id);
      if (held?.buffer !== sample.buffer) {
        // Crossfade a late take in once, without restarting it on every tick.
        if (held) release(held, t, 2 * FOLLOW);
        const pcm = sample.approved && !SUSTAINED.has(voice) ? sample.buffer : seamless(audio, sample.buffer);
        held = this.start(audio, busOfHeld(buses, voice, bus), sample.buffer, pcm, pan, t, cut);
        held.rate.value = speed;
        this.playing.set(id, held);
      }
      held.gain.gain.setTargetAtTime(level, t, FOLLOW);
      held.pan.setTargetAtTime(pan, t, FOLLOW);
      held.rate.setTargetAtTime(speed, t, FOLLOW);
      if (cut) held.cut?.frequency.setTargetAtTime(cut, t, FOLLOW);
    }
  }

  private start(
    audio: BaseAudioContext,
    bus: AudioNode,
    buffer: AudioBuffer,
    pcm: AudioBuffer,
    pan: number,
    t: number,
    top: number | undefined,
  ): Held {
    const cut = top === undefined ? null : link(audio.createBiquadFilter(), bus);
    if (cut && top) {
      cut.type = 'lowpass';
      cut.frequency.value = top;
    }
    const gain = gainOn(audio, 0, cut ?? bus);
    const panner = link(audio.createStereoPanner(), gain);
    panner.pan.value = pan;
    const src = link(audio.createBufferSource(), panner);
    src.buffer = pcm;
    src.loop = true;
    src.onended = () => {
      src.disconnect();
      panner.disconnect();
      gain.disconnect();
      cut?.disconnect();
    };
    src.start(t);
    return { src, gain, buffer, pan: panner.pan, rate: src.playbackRate, cut };
  }
}
