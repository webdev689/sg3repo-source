import { gunSounds } from '../../../shared/armory.ts';
import { FoundrySound } from './foundrySound.ts';
import type { Score } from './score.ts';

const now = () => performance.timeOrigin + performance.now();

/** A reload or vent lasts across many frames. Keep its sources separate from the
 * shot tails, so the next loop or a change of film can end the action cleanly. */
export class FoundryPlayback {
  private readonly shots: FoundrySound;
  private readonly score: Pick<Score, 'guns' | 'fx'>;
  private selected: ({ id: number } & ReturnType<typeof gunSounds>) | null = null;
  private action: AbortController | undefined;
  private after = 0;

  constructor(score: Pick<Score, 'guns' | 'fx'>) {
    this.score = score;
    this.shots = new FoundrySound(score);
  }

  select(film: Parameters<FoundrySound['select']>[0]) {
    this.shots.select(film);
    this.endAction();
    this.selected = null;
    if (!film?.sound || film.paused || film.mode !== 'weapon') return;
    const gun = gunSounds({ foundry: film.faction, variant: film.variant });
    this.selected = { id: film.id, ...gun };
    this.score.guns([gun.reload]);
  }

  stop() {
    this.shots.stop();
    this.endAction();
  }

  private endAction(timestamp = now()) {
    this.action?.abort();
    this.action = undefined;
    this.after = timestamp;
  }

  shot(cue: Parameters<FoundrySound['shot']>[0]) {
    const { id, voice, at } = cue;
    if (this.selected?.id !== id || !(at > this.after) || now() - at > 120) return;
    if (voice !== this.selected.fire && voice !== this.selected.reload) return;
    this.endAction(at);
    if (voice === this.selected.fire) {
      this.shots.shot(cue);
      return;
    }
    this.action = new AbortController();
    const { signal } = this.action;
    this.score.fx(voice, 0, 1, undefined, { signal, current: () => !signal.aborted && now() - at <= 120 });
  }
}
