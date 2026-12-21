// Decode the title once on the clock handed to the mission. A dropped download
// or short decode gets one fresh read before the opening falls back to the game.
import { fetchAudio, retryAudio, type LoadAudio } from './audioBank.ts';
import { clockedBuffer } from './clockedBuffer.ts';
import { PREFS_KEY, readPrefs } from '../platform/preferences.ts';
import { A_END, blendLoop } from './openingClock.ts';

export function openingScore(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio = fetchAudio) {
  return retryAudio(async () => {
    const pcm = await audio.decodeAudioData(await load('opening/score'));
    const music = clockedBuffer(pcm, A_END);
    blendLoop(music);
    return music;
  }, true);
}

/** The opening's score as loud as the game's music: its title loop as loud as the game's title theme where the two
 *  meet, at the player's saved volume and music level. */
const OPENING_LEVEL = 0.38;
export function scoreLevel(): number {
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(PREFS_KEY);
  } catch {
    // No storage: the fresh settings.
  }
  const prefs = readPrefs(kept, false);
  return OPENING_LEVEL * prefs.volume * (prefs.music ?? 1);
}
