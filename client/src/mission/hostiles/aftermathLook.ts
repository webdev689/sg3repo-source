// One soldier's falls: what his look and his take change, laid over his army's first soldier. Pack order is
// `ranks` in `tools/stargrim/derive_aftermath.py`: the first soldier in the later takes, then every look in all.
import { cells, longCell, short, type FallPack } from './aftermathPack.ts';
import { LOOKS } from './soldierLooks.ts';
import { CLEAR, type Spans } from './spans.ts';

/** The cells of one look, in however many takes, and of the whole pack. */
const each = (takes: number) => cells + (takes - 1) * short;
export const rankCells = (takes: number) => (takes - 1) * short + LOOKS * each(takes);
/** How far from the head's joint a helmet's own outline can stand out of the kit's, pixels. */
const HELMET = 9;

export type Falls = Pick<FallPack, 'copy' | 'body' | 'anchors'>;

/** Until `ranks` is in, everyone falls as the first soldier in his first take. */
export function dressed(kit: FallPack, ranks: Spans | undefined, look: number, takes: number, asked: number): Falls {
  if (!ranks) return kit;
  const take = Math.min(asked, takes - 1);
  const own = (takes - 1) * short + look * each(takes) + (take ? cells + (take - 1) * short : 0);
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
