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
  private fetching = false;
  private retryAt = 0;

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
    if (!shown || this.fetching || performance.now() < this.retryAt) return;
    if (shown.blood === blood && shown.ranks) return;
    this.fetching = true;
    void (shown.blood === blood ? this.dress(shown) : this.load(blood))
      .catch((cause: unknown) => {
        this.retryAt = performance.now() + retryMs;
        console.warn('Could not load the falls:', cause);
      })
      .finally(() => {
        this.fetching = false;
      });
  }
}
