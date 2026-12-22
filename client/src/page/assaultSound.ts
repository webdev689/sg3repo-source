// Follow two finite prints on the same simulation clock. The audio thread
// plays through normal frame gaps. Correct an actual seek, dropout or cold
// join without waiting for a second one-shot from the room.
import { pantherLine, siegeSpan } from '../platform/panthers.ts';
import type { AudioBank, Sample } from './audioBank.ts';
import { release, type Effect } from './scoreMixer.ts';
import { effectGain } from './soundMeasure.ts';

type Name = 'panthers' | 'strafe';
type Play = (name: Name, pan: number, sample: Sample & { offset: number }, when: number) => void;
const launch = siegeSpan - pantherLine[0].start;

export class AssaultSound {
  private readonly reflected = new WeakMap<AudioBuffer, AudioBuffer>();
  private readonly retryAt = new Map<Name, number>();

  follow(
    audio: Pick<BaseAudioContext, 'currentTime' | 'createBuffer'>,
    bank: Pick<AudioBank, 'peek' | 'buffer'>,
    active: Map<AudioBufferSourceNode, Effect>,
    offset: number,
    pan: number,
    rear: boolean,
    play: Play,
  ) {
    const t = audio.currentTime + 0.004;
    for (const name of ['panthers', 'strafe'] as const) {
      const flight = name === 'strafe';
      const age = flight ? offset - launch : offset;
      const id = 'orbit.' + name;
      const source = bank.peek(id);
      if ((!source || source.partial) && age >= 0 && t >= (this.retryAt.get(name) ?? 0)) {
        this.retryAt.set(name, t + 2);
        // The next live update joins at its own age. A late decode can
        // never start a voice in a different encounter or behind pause.
        void bank.buffer(id).catch(() => undefined);
      }
      const alive = source && age >= 0 && age < source.buffer.duration;
      const buffer = alive && rear ? this.reverse(audio, source.buffer) : source?.buffer;
      // The aircraft sweeps overhead. Bring it across centre as it passes.
      const side = flight ? pan * Math.max(0, Math.min(0.5, (4.75 - age) * 0.4)) : pan;
      // A stereo panner sums the correlated ends of these prints when
      // looking sideways. Compensate so a turn cannot drown the radio.
      const scale = 1 / Math.sqrt(1 + 0.88 * Math.sin(Math.abs(side) * (Math.PI / 2)));
      const gain = (source?.gain ?? 0) * scale;
      let playing = false;
      for (const [src, voice] of active) {
        if (voice.effect !== name) continue;
        if (alive && src.buffer === buffer && Math.abs(t - voice.start - age) <= 0.095) {
          voice.pan?.setTargetAtTime(side, t, 0.036);
          voice.gain.gain.setTargetAtTime(effectGain(name, { ...source, buffer, gain }, true), t, 0.036);
          playing = true;
        } else {
          release(voice, t, 0.033);
          active.delete(src);
        }
        break;
      }
      if (!playing && alive && buffer) play(name, side, { ...source, buffer, gain, offset: age }, t);
    }
  }

  // Looking back must swap the two flanking engines, not just centre them.
  // Cache one copy per master only if the player ever turns their back.
  private reverse(audio: Pick<BaseAudioContext, 'createBuffer'>, clip: AudioBuffer) {
    if (clip.numberOfChannels !== 2) return clip;
    let reversed = this.reflected.get(clip);
    if (!reversed) {
      reversed = audio.createBuffer(2, clip.length, clip.sampleRate);
      reversed.getChannelData(0).set(clip.getChannelData(1));
      reversed.getChannelData(1).set(clip.getChannelData(0));
      this.reflected.set(clip, reversed);
    }
    return reversed;
  }
}
