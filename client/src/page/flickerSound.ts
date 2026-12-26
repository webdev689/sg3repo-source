// Original V3 takes packed once at build time by derive_flicker_voice.py. Preserve the 52/60 s lock in the
// charge, the full 69/60 s wind-up and both shift contacts at the exact sample rate of the synthesizer.
import { ART } from '../platform/art.ts';
import type { Sample } from './audioBank.ts';
import { voiceSheet } from './voiceSheet.ts';

export function flickerSounds(audio: Pick<BaseAudioContext, 'createBuffer'>, bytes: ArrayBuffer): Map<string, Sample> {
  if (bytes.byteLength !== ART['mission/flicker/voice'][2]) throw Error('Incomplete Flicker voice');
  return voiceSheet(audio, bytes, ART['mission/flicker/voice'][2], 'orbit.flicker', 44100, 7);
}
