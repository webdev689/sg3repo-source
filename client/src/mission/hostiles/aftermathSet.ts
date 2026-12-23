// Which of Dorset's falls are in hand: the kit's own, or its own without blood, where the body falls whole. The other
// looks and takes are over twice as large and follow behind, so no mission waits for them.
import { inflated, retryMs } from '../fetch.ts';
import { rankCells } from './aftermathLook.ts';
import { Dorset } from './aftermathPack.ts';
import { Spans } from './spans.ts';

interface Shown {
  readonly blood: boolean;
  readonly pack: Dorset;
  readonly ranks?: Spans;
}

export class FallSet {
  shown: Shown | undefined;
  /** When each file may next be asked for: never while it is on its way, and only after a wait once it has failed. */
  private readonly nextTry = new Map<string, number>();

  /** Fetches one set, and keeps it alone. */
  async load(blood: boolean): Promise<void> {
    const pack = new Dorset(await inflated(blood ? 'mission/aftermath/dorset' : 'mission/aftermath/dorset-clean'));
    this.shown = { blood, pack };
  }

  private async dress(shown: Shown): Promise<void> {
    const name = shown.blood ? 'mission/aftermath/dorset-ranks' : 'mission/aftermath/dorset-ranks-clean';
    const ranks = new Spans(await inflated(name), rankCells);
    if (this.shown === shown) this.shown = { ...shown, ranks };
  }

  /** The player's setting this frame: a change fetches the other set, and the one in hand plays until it is in. */
  follow(blood: boolean): void {
    const { shown } = this;
    const dressing = shown?.blood === blood;
    if (!shown || (dressing && shown.ranks)) return;
    const file = `${dressing ? 'ranks' : 'falls'} ${blood}`;
    if (performance.now() < (this.nextTry.get(file) ?? 0)) return;
    this.nextTry.set(file, Infinity);
    void (dressing ? this.dress(shown) : this.load(blood)).then(
      () => this.nextTry.delete(file),
      (cause: unknown) => {
        this.nextTry.set(file, performance.now() + retryMs);
        console.warn('Could not load the falls:', cause);
      },
    );
  }
}
