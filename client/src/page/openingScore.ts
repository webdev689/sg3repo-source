// Decode the title once on the clock handed to the mission. A dropped download
// or short decode gets one fresh read before the opening falls back to the game.
import { fetchAudio, retryAudio, type LoadAudio } from './audioBank.ts';
import { clockedBuffer } from './clockedBuffer.ts';
import { A_END, blendLoop } from './openingClock.ts';

export function openingScore(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio = fetchAudio) {
  return retryAudio(async () => {
    const pcm = await audio.decodeAudioData(await load('opening/score'));
    const music = clockedBuffer(pcm, A_END);
    blendLoop(music);
    return music;
  }, true);
}
