// A figure's card for one frame: the forge's layers it stacks in its move, each with its strips' texture, its cell,
// its weights and the mark of its skin's texels, and the parts whose skin the worn layers among them hide. A card
// whose strips are still loading keeps the last one drawn, so a figure first asked for a move holds its last frame
// until the move's strips arrive, rather than vanish.
import type { CardJob, CardLayer } from '../forge/cardDraw.ts';
import { boxOf, type ForgeIndex, hiddenParts, layerCell } from '../forge/looks.ts';
import type { SkinSwap } from '../forge/stack.ts';
import { MOST_LAYERS } from '../forge/stackShader.ts';
import type { StripStore } from '../forge/strips.ts';

/** What a card shows: the body, its layers bottom first, the move, its frame, the view and whether mirrored. */
export interface CardAsk {
  readonly body: string;
  readonly layers: readonly string[];
  readonly move: string;
  readonly frame: number;
  readonly view: number;
  readonly mirrored: boolean;
}

/** A layer's weight in the index, metres, in depth units: a mirrored twin's own, else its plain layer's. */
function weight(table: Readonly<Record<string, number>>, layer: string, scale: number): number {
  return Math.round((table[layer] ?? table[layer.replace(/_l$/, '')] ?? 0) * scale);
}

/** The card `ask` stacks from `index`'s strips in `strips`: undefined while one of its strips loads; null where the
 *  forge draws none of its layers in the move. */
export function cardJob(
  index: ForgeIndex,
  strips: StripStore,
  ask: CardAsk,
  skin: SkinSwap,
): CardJob | null | undefined {
  const box = boxOf(index, ask.body, ask.layers, ask.move);
  if (!box) return null;
  const { scale } = index.depth;
  const layers: CardLayer[] = [];
  const stacked: string[] = [];
  let loading = false;
  for (const layer of ask.layers.slice(0, MOST_LAYERS)) {
    const cell = layerCell(index, ask.body, layer, ask.move);
    const strip = cell && strips.strip(ask.body, layer, ask.move);
    if (strip === undefined) loading = true;
    if (!cell || !strip) continue;
    stacked.push(layer);
    layers.push({
      texture: strip.texture,
      stripHeight: strip.height,
      cell,
      order: weight(index.order, layer, scale),
      cover: weight(index.cover, layer, scale),
      under: weight(index.under, layer, scale),
      skin: index.tones.skin ?? 0,
    });
  }
  if (loading) return undefined;
  if (layers.length === 0) return null;
  const frame = Math.max(0, Math.min(box.frames - 1, ask.frame));
  // Only a layer stacked hides skin: one the forge leaves out of the move would bare nothing in its place.
  const hides = hiddenParts(index, stacked);
  const element = index.tones.element ?? 0;
  return { box, view: ask.view, frame, mirrored: ask.mirrored, layers, depth: index.depth, skin, hides, element };
}

/** A card kept from frame to frame: the one asked for once its strips are in, else the last drawn. */
export class KeptCard {
  private last: CardJob | null = null;
  /** The ask the card drawn answers: what the marks on it (a muzzle, a sight) are read from. */
  shown: CardAsk | null = null;

  /** The card to draw for `ask` now, or null with none to draw. The last card is drawn again only while the store
   *  still holds its strips, which it then keeps from being let go. */
  now(index: ForgeIndex, strips: StripStore, ask: CardAsk, skin: SkinSwap): CardJob | null {
    const job = cardJob(index, strips, ask, skin);
    if (job !== undefined) [this.last, this.shown] = [job, job && ask];
    else if (this.last && !this.last.layers.every((layer) => strips.keep(layer.texture)))
      [this.last, this.shown] = [null, null];
    return this.last;
  }
}
