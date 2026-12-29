// The opening's film as its two decoders play it: readied at a place in it, and held to the opening's clock.
import { artAt } from '../platform/art.ts';

/** How long the film's first frame may take, milliseconds, before the game starts without it. */
const FILM_WAIT_MS = 60_000;

/** One of the film's two decoders, with what the player keeps on it. */
export interface Deck {
  readonly video: HTMLVideoElement;
  /** Counts each wait for a frame, so a later one cancels an earlier. */
  token: number;
  /** Readied for the next pass. */
  ready: boolean;
  /** When its position was last set to the clock's. */
  corrected: number;
}

/** Both decoders must request the film with CORS before setting src so the canvas can draw its frames. */
export function newDeck(video: HTMLVideoElement): Deck {
  video.crossOrigin = 'anonymous';
  return { video, token: 0, ready: false, corrected: -1 };
}

/** Seeks `deck` to `t` once its metadata is in, then waits for a frame decoded there: whether it is still wanted. A
 *  download that failed is asked for once more. */
export function cue(deck: Deck, t: number): Promise<boolean> {
  const token = ++deck.token;
  const { video } = deck;
  if (!video.src) video.src = artAt('opening/film');
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let [armed, again] = [false, true];
    const check = () => {
      if (deck.token !== token) return resolve(false);
      if (video.error && again) {
        [armed, again] = [false, false];
        video.src = artAt('opening/film');
      }
      if (video.error || performance.now() - start > FILM_WAIT_MS)
        return reject(new Error(video.error ? `The film cannot play: ${video.error.message}` : 'Video timeout'));
      if (video.readyState >= 1 && !armed) {
        armed = true;
        if (Math.abs(video.currentTime - t) > 0.001) video.currentTime = t;
      }
      if (armed && video.readyState >= 2 && !video.seeking) return resolve(true);
      setTimeout(check, 16);
    };
    check();
  });
}

/** Holds `deck` to the clock's `pos` at its time `now`: a jump where it has drifted far, else a play rate a little off
 *  one. */
export function correct(deck: Deck, pos: number, now: number): void {
  const { video } = deck;
  if (video.seeking || video.readyState < 2) return;
  const drift = pos - video.currentTime;
  if (video.ended || (Math.abs(drift) > 0.12 && now - deck.corrected > 0.4)) {
    deck.corrected = now;
    video.currentTime = pos;
    return;
  }
  const rate = Math.abs(drift) > 0.032 ? 1 + Math.min(0.04, Math.max(-0.04, drift * 0.7)) : 1;
  if (Math.abs(rate - video.playbackRate) > 0.004) video.playbackRate = rate;
  if (video.paused && !video.seeking && !video.ended) video.play().catch(() => {});
}
