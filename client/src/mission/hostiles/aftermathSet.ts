// Which of an army's falls are in hand: its first soldier's, or his without blood, where the body falls whole. The
// other looks and takes are over twice as large and follow behind, so no mission waits for them.
import type { Army } from '../../rules/enemies.ts';
import { inflated, retryMs } from '../fetch.ts';
import { rankCells } from './aftermathLook.ts';
import { FallPack } from './aftermathPack.ts';
import { TAKES } from './soldierLooks.ts';
import { Spans } from './spans.ts';

interface Shown {
  readonly blood: boolean;
  readonly pack: FallPack;
  readonly ranks?: Spans;
}

export class FallSet {
  shown: Shown | undefined;
  /** When each file may next be asked for: never while it is on its way, and only after a wait once it has failed. */
  private readonly nextTry = new Map<string, number>();
  private readonly army: Army;

  constructor(army: Army) {
    this.army = army;
  }

  private file(blood: boolean, ranks: boolean) {
    const name = this.army.toLowerCase() as Lowercase<Army>;
    return inflated(`mission/aftermath/${name}${ranks ? '-ranks' : ''}${blood ? '' : '-clean'}`);
  }

  /** Fetches one set, and keeps it alone. */
  async load(blood: boolean): Promise<void> {
    this.shown = { blood, pack: new FallPack(await this.file(blood, false)) };
  }

  private async dress(shown: Shown): Promise<void> {
    const ranks = new Spans(await this.file(shown.blood, true), rankCells(TAKES[this.army]));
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
