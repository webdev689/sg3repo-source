// Project the passing escort, road and battle into the same ambience bus as the flats.
// Each keeps its own place through a pause or a late join, independent of the music.
import type { SurveyCue } from '../platform/soundSaid.ts';
import type { AudioBank } from './audioBank.ts';
import { gainOn, link, release, type Effect } from './scoreMixer.ts';
import { MOST_VOICES } from './scoreTables.ts';
import { effectGain } from './soundMeasure.ts';

export function playSurvey(
  audio: BaseAudioContext,
  bank: Pick<AudioBank, 'peek'>,
  roomBus: GainNode,
  active: Map<AudioBufferSourceNode, Effect>,
  cues: readonly SurveyCue[],
): void {
  const t = audio.currentTime + 0.004;
  const moving = 'survey.pass.';
  for (const [src, voice] of active) {
    if (!voice.effect.startsWith(moving) || cues.some((cue) => moving + cue.id === voice.effect)) continue;
    release(voice, t, 0.06);
    active.delete(src);
  }
  for (const { id, gain: level, pan, offset, rate } of cues) {
    const sample = bank.peek(id);
    // The next live update joins a late decode. A skipped shot cannot fire after the cut.
    if (!sample || (offset ?? 0) >= sample.buffer.duration) continue;
    const effect = (offset === undefined ? 'survey.' : moving) + id;
    const speed = sample.rate * rate;
    const value = effectGain('survey', sample) * level;
    if (offset !== undefined) {
      const voice = Array.from(active.values()).find((voice) => voice.effect === effect);
      if (voice) {
        if (Math.abs(t - voice.start - offset / speed) < 0.19) {
          voice.pan?.setTargetAtTime(pan, t, 0.036);
          voice.gain.gain.setTargetAtTime(value, t, 0.036);
          continue;
        }
        release(voice, t, 0.045);
        active.delete(voice.src);
      }
    }
    if (active.size >= MOST_VOICES) continue;
    const gain = gainOn(audio, value, roomBus);
    const panner = link(audio.createStereoPanner(), gain);
    panner.pan.value = pan;
    const src = link(audio.createBufferSource(), panner);
    src.buffer = sample.buffer;
    src.playbackRate.value = speed;
    const start = t - (offset ?? 0) / speed;
    active.set(src, { effect, src, gain, pan: panner.pan, start });
    src.onended = () => {
      src.disconnect();
      panner.disconnect();
      gain.disconnect();
      active.delete(src);
    };
    if (offset !== undefined) {
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(value, t, 0.036);
    }
    src.start(t, offset ?? 0);
  }
}
