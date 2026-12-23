// One soldier's falls: what his look and his take change, laid over the kit's own soldier. Pack order is
// `ranks` in `tools/stargrim/derive_aftermath.py`: the kit's soldier in takes 1 and 2, then every look in all three.
import { cells, longCell, short, type Dorset } from './aftermathPack.ts';
import { LOOKS } from './soldierLooks.ts';
import { CLEAR, type Spans } from './spans.ts';

const each = cells + 2 * short;
export const rankCells = 2 * short + LOOKS * each;
/** How far from the head's joint a helmet's own outline can stand out of the kit's, pixels. */
const HELMET = 9;

export type Falls = Pick<Dorset, 'copy' | 'body' | 'anchors'>;

/** Until `ranks` is in, everyone falls as the kit's own soldier in its first take. */
export function dressed(kit: Dorset, ranks: Spans | undefined, look: number, take: number): Falls {
  if (!ranks) return kit;
  const own = 2 * short + look * each + (take ? cells + (take - 1) * short : 0);
  return {
    copy(cell, out) {
      if (take) ranks.copy((take - 1) * short + cell, out);
      else kit.copy(cell, out);
      ranks.copy(own + cell, out);
    },
    // Only the helmet changes the body's outline. A gun of another shape is never part of it.
    body(cell, visit) {
      kit.body(cell, visit);
      const head = kit.anchors(longCell(cell))[0]!;
      ranks.visit(own + cell, (pixel, colour) => {
        if (colour !== CLEAR && Math.hypot((pixel % 256) - head.x, (pixel >> 8) - head.y) < HELMET) visit(pixel);
      });
    },
    anchors: (p) => kit.anchors(p),
  };
}
