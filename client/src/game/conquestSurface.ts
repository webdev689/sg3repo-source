// Paint the Starfarer inventory's finishes with the chart's existing vertex stream.
// No additional atlas for panels, no separate UI canvas or additional hit regions.
import { kit } from '../platform/kitSurface.ts';
import type { Bounds, Paint } from './conquestTypes.ts';

export { kit };
type Finish = 'plate' | 'action' | 'slot' | 'tab' | 'socket';

export function border(paint: Paint, x: number, y: number, w: number, h: number, edge: readonly string[]) {
  paint.rect(x, y, w, 1, edge[0]!);
  paint.rect(x + w - 1, y + 1, 1, h - 1, edge[1]!);
  paint.rect(x, y + h - 1, w, 1, edge[2]!);
  paint.rect(x, y + 1, 1, h - 2, edge[3]!);
}

export function metal(paint: Paint, x: number, y: number, w: number, h: number, finish: Finish = 'plate', hot = false) {
  const inset = finish === 'socket';
  const active = finish === 'slot';
  const edge = finish === 'action' ? kit.actionEdge : kit.edge;
  const colors = kit[finish];
  if (!inset && finish !== 'tab') paint.rect(x, y + 2, w, h, '#0107128c');
  // The kit's light falls from the upper left. Keep the bevel one CSS pixel at every DPR.
  const last = colors[colors.length - 1]!;
  const mid = finish === 'plate' ? kit.plate[1] : colors[0];
  paint.triangle([x, y], [x + w, y], [x, y + h], colors[0], mid, mid);
  paint.triangle([x, y + h], [x + w, y], [x + w, y + h], mid, mid, last);
  if (inset) {
    paint.rect(x, y, w, 1, '#030913');
    paint.gradient(x, y + 1, w, 4, '#01061085', '#01061000');
    paint.rect(x, y + h - 1, w, 1, '#40576c');
  } else if (finish === 'tab') {
    paint.gradient(x, y, w, h, ...kit.tab);
    paint.rect(x, y, w, 1, '#bd915764');
    paint.rect(x, y + h - 3, w, 3, kit.underline);
  } else {
    const tint = active ? kit.gold : hot ? kit.ice : '';
    border(paint, x, y, w, h, tint ? [tint, tint, tint, tint] : edge);
    paint.rect(x + 1, y + 1, w - 2, 1, kit.gleam);
    paint.rect(x + 1, y + h - 3, w - 2, 2, '#0309135a');
    if (active) paint.rect(x + 1, y + 1, 2, h - 2, kit.gold);
  }
  if (hot) paint.rect(x + 1, y + 1, w - 2, h - 2, '#bcf6ff14');
}

export function heading(paint: Paint, title: string, x: number, mid: number, size: number, span: number) {
  const offset = Math.ceil(size * 0.48);
  const width = Math.min(span - offset, paint.width(title, size, 'display'));
  const half = size * 0.34;
  paint.line(x + 3, mid - half, x + 1, mid + half, kit.slash[0], Math.max(2, size * 0.14));
  paint.text(title, x + offset, mid + 1.5, size, '#030a12', 'display', 'left', width);
  paint.text(title, x + offset, mid, size, kit.text, 'display', 'left', width);
  const start = x + offset + width + 9;
  if (start + 5 < x + span) {
    const end = x + span;
    paint.rect(start, mid + 1, end - start, 1, '#050c17');
    paint.triangle([start, mid], [end, mid], [start, mid + 1], kit.rail[0], kit.rail[2], kit.rail[0]);
    paint.triangle([start, mid + 1], [end, mid], [end, mid + 1], kit.rail[0], kit.rail[2], kit.rail[2]);
  }
}

// Tint beyond the projection without framing every reading in metal.
export function columnLight(paint: Paint, { x, y, w, h }: Bounds) {
  paint.gradient(x, y, w, h, '#061725e3', '#04111df2');
  if (x) {
    paint.rect(x, y, 1, h, '#87d9e742');
    paint.gradient(x, y, 2, h * 0.33, '#96e9f8ab', '#96e9f800');
  } else paint.rect(x, y, w, 1, '#87d9e75e');
}
