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

/** Starfarer's inspection bay. Keep the grid and gauge marks behind the live world. */
export function rack(paint: Paint, { x, y, w, h }: Bounds, center: number) {
  paint.gradient(x, y, w, h, kit.rack[1], kit.rack[2]);
  const pitch = Math.round(Math.min(22, Math.max(13, h / 8)));
  paint.glow(center, y + h * 0.48, h * 0.86, kit.rack[0] + 'ea');
  for (let pos = x + pitch; pos < x + w; pos += pitch) paint.rect(pos, y, 1, h, kit.grid);
  for (let pos = y + pitch; pos < y + h; pos += pitch) paint.rect(x, pos, w, 1, kit.grid);
  paint.gradient(x, y, w, h * 0.2, '#06111d88', '#06111d00');
  paint.gradient(x, y + h * 0.68, w, h * 0.32, '#07121e00', '#07121ecc');
  // The two inspection dials sit just outside the silhouette, beneath the planet's atmosphere.
  if (h > 95) {
    const size = Math.min(h * 0.44, w * 0.19);
    const middle = y + Math.round(h / 2);
    for (const radius of [size, size + 5]) {
      let lastX = center + radius;
      let lastY = middle;
      for (let i = 1; i <= 64; i++) {
        const angle = (i * Math.PI) / 32;
        const nextX = center + Math.cos(angle) * radius;
        const nextY = middle + Math.sin(angle) * radius;
        paint.line(lastX, lastY, nextX, nextY, '#c5e7f52e', 1);
        lastX = nextX;
        lastY = nextY;
      }
    }
  }
  const step = Math.max(5, Math.round(h / 22));
  for (let i = -6; i <= 6; i++) {
    const length = i === 0 ? 9 : 4;
    paint.rect(x + w - length - 6, Math.round(y + h / 2) + i * step, length, 1, '#b4d0de94');
  }
  border(paint, x, y, w, h, kit.edge);
}

export function rim(paint: Paint, width: number, height: number) {
  const cut = width < 700 ? 7 : 12;
  for (const x of [0, width])
    for (const y of [0, height]) {
      const endX = x ? x - cut : cut,
        endY = y ? y - cut : cut;
      paint.triangle([x, y], [endX, y], [x, endY], '#050a11');
      paint.line(endX, y, x, endY, '#8da9bc', 3);
    }
  const length = width - 2 * cut;
  paint.rect(cut, 0, length, 2, '#67859b');
  paint.rect(cut, height - 2, length, 2, '#496477');
  paint.rect(0, cut, 2, height - 2 * cut, '#7591a5');
  paint.rect(width - 2, cut, 2, height - 2 * cut, '#496477');
}
