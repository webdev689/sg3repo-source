// Which of Dorset's falls are in hand: the kit's own, or its own without blood, where the body falls whole.
import { artBytes, retryMs } from '../fetch.ts';
import { Dorset } from './aftermathPack.ts';

export class FallSet {
  shown: { readonly blood: boolean; readonly pack: Dorset } | undefined;
  private fetching = false;
  private retryAt = 0;

  /** Fetches one set, and keeps it alone. */
  async load(blood: boolean): Promise<void> {
    const bytes = await artBytes(blood ? 'mission/aftermath/dorset' : 'mission/aftermath/dorset-clean');
    const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('deflate'));
    this.shown = { blood, pack: new Dorset(await new Response(stream).arrayBuffer()) };
  }

  /** The player's setting this frame: a change fetches the other set, and the one in hand plays until it is in. */
  follow(blood: boolean): void {
    if (!this.shown || this.shown.blood === blood || this.fetching || performance.now() < this.retryAt) return;
    this.fetching = true;
    void this.load(blood)
      .catch((cause: unknown) => {
        this.retryAt = performance.now() + retryMs;
        console.warn('Could not load the falls:', cause);
      })
      .finally(() => {
        this.fetching = false;
      });
  }
}
