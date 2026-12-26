// The preview embeds the same sheet that art.py stages for the game.
import { ART } from '../platform/art.ts';
import { SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { voiceSheet } from './voiceSheet.ts';

const names = Object.values(SOUNDS)
  .flatMap(takesOf)
  .filter((id) => id.startsWith('mastiff.'));

export function mastiffSounds(audio: Pick<BaseAudioContext, 'createBuffer'>, bytes: ArrayBuffer) {
  const calls = voiceSheet(audio, bytes, ART['mission/mastiff/voice'][2], 'mastiff.', 24000, names.length);
  for (const id of names) if (!calls.has(id)) throw Error('Missing Mastiff voice ' + id);
  return calls;
}
