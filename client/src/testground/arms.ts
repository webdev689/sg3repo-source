// What the figure holds, and the way a weapon comes to hand: a weapon asked for while another is held puts that one
// away first, its holster played, and then draws the new one, its draw played. Both weapons are always carried, so
// one not in hand hangs where it is stowed. A draw or a holster the forge has no frames for is done at once.
import type { Carry } from '../forge/figure.ts';
import type { Weapon } from '../platform/testground.ts';

/** How long each frame of a draw or a holster shows, seconds. A placeholder, not game design: the owner has not said
 *  how fast a weapon comes to hand. */
export const PLACEHOLDER_DRAW_FRAME_SECONDS = 0.1;

type Held = Exclude<Weapon, 'none'>;

/** A draw or a holster under way: which weapon, how far through, and how long it takes. */
interface Moving {
  readonly kind: 'draw' | 'holster';
  readonly weapon: Held;
  elapsed: number;
  readonly seconds: number;
}

export class Arms {
  /** The weapon wanted in hand once what is under way is done. */
  wanted: Weapon = 'none';
  /** The weapon last drawn, which the ready key draws again. */
  last: Held = 'blade';
  private hand: Weapon = 'none';
  private moving: Moving | null = null;
  private readonly framesOf: (move: string) => number;

  /** Arms whose draws and holsters last as many frames as the forge draws of each (`framesOf`, 0 where none). */
  constructor(framesOf: (move: string) => number) {
    this.framesOf = framesOf;
  }

  /** The weapon in hand and ready: drawn, and no draw or holster under way. */
  get ready(): Weapon {
    return this.moving ? 'none' : this.hand;
  }

  /** The weapon shown in the panel: the one in hand, or the one coming to it. */
  get shown(): Weapon {
    return this.wanted;
  }

  /** The draw or the holster under way, as a move and how far through it, 0 to 1; null when none is. */
  get act(): { readonly move: string; readonly progress: number } | null {
    const moving = this.moving;
    if (!moving) return null;
    return { move: `${moving.weapon}_${moving.kind}`, progress: Math.min(1, moving.elapsed / moving.seconds) };
  }

  /** Where `weapon` is: in hand, coming to it or going from it, or stowed. */
  carryOf(weapon: Held): Carry {
    if (this.moving?.weapon === weapon) return 'moving';
    return this.hand === weapon ? 'held' : 'stowed';
  }

  /** The ready key: puts the weapon in hand away, or draws the last one held. */
  readied(): void {
    this.wanted = this.wanted === 'none' ? this.last : 'none';
  }

  /** A weapon's own key: draws it, or puts it away if it is the one wanted already. */
  toggled(weapon: Held): void {
    this.wanted = this.wanted === weapon ? 'none' : weapon;
  }

  /** Moves the draw or the holster on by `seconds`, and begins the next one what is wanted needs. */
  step(seconds: number): void {
    let left = Math.max(0, seconds);
    for (;;) {
      const moving = this.moving;
      if (moving) {
        const used = Math.min(left, moving.seconds - moving.elapsed);
        moving.elapsed += used;
        left -= used;
        if (moving.elapsed < moving.seconds) return;
        this.moving = null;
        this.hand = moving.kind === 'draw' ? moving.weapon : 'none';
      }
      if (this.hand === this.wanted) return;
      if (this.hand !== 'none') this.begin('holster', this.hand);
      else if (this.wanted !== 'none') this.begin('draw', this.wanted);
    }
  }

  private begin(kind: Moving['kind'], weapon: Held): void {
    if (kind === 'draw') this.last = weapon;
    const seconds = this.framesOf(`${weapon}_${kind}`) * PLACEHOLDER_DRAW_FRAME_SECONDS;
    if (seconds > 0) this.moving = { kind, weapon, elapsed: 0, seconds };
    else this.hand = kind === 'draw' ? weapon : 'none';
  }
}
