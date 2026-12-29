import { gunSounds } from '../../../shared/armory.ts';
import type { FoundryFilm } from '../platform/foundry.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { Score } from './score.ts';
import type { Effect } from './scoreMixer.ts';

// Worker and page have different performance.now() origins. Reject both
// old messages from another clip and late arrivals after the page stalled.
const now = () => performance.timeOrigin + performance.now();
type Film = Pick<FoundryFilm, 'mode' | 'paused' | 'sound' | 'id' | 'faction' | 'variant'>;
type Shot = Extract<ScoreCommand, { kind: 'foundryShot' }>;
export interface FoundryReport {
  readonly signal: AbortSignal;
  current(): boolean;
}

export class FoundrySound {
  private clip: ({ id: number } & ReturnType<typeof gunSounds>) | null = null;
  private after = 0;
  private playing: AbortController | undefined;
  private readonly score: Pick<Score, 'fx' | 'guns'>;

  constructor(score: Pick<Score, 'fx' | 'guns'>) {
    this.score = score;
  }

  select(film: Film | null) {
    this.stop();
    this.clip = null;
    if (!film?.sound || film.paused || film.mode !== 'weapon') return;
    const { fire, reload } = gunSounds({ foundry: film.faction, variant: film.variant });
    this.clip = { id: film.id, fire, reload };
    this.score.guns([fire, reload]);
  }

  stop() {
    this.playing?.abort();
    this.playing = undefined;
    this.after = now();
  }

  shot({ id, voice, at }: Shot) {
    if (this.clip?.id !== id || !(at > this.after) || now() - at > 120) return;
    if (voice !== this.clip.fire && voice !== this.clip.reload) return;
    this.after = at;
    this.playing ??= new AbortController();
    // A cold sample can finish decoding after the next round. Keep the
    // latest attack only, while its predecessors' live tails decay naturally.
    const { signal } = this.playing;
    this.score.fx(voice, 0, 1, undefined, {
      signal,
      current: () => !signal.aborted && this.after === at && now() - at <= 120,
    });
  }
}

/** Stop only this film's sources, including any layers scheduled for later.
 * A naturally ended source must also release its cancellation listener. */
export function watchReport(
  signal: AbortSignal,
  src: AudioBufferSourceNode,
  active: Map<AudioBufferSourceNode, Effect>,
) {
  const stop = () => {
    src.stop(0);
    active.delete(src);
  };
  signal.addEventListener('abort', stop, { once: true });
  return () => signal.removeEventListener('abort', stop);
}
