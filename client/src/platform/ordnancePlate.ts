// Shared pixel grid for the station, briefing and the small projection in the field.
import { C, painter } from './portrait/painter.ts';

export const EMBLEM_WIDTH = 54;
export const EMBLEM_HEIGHT = 48;

// The accent takes the live colour, including the watch's dimmed and charging states.
export const accent = '@';
export const black = C.ink,
  dark = '#182433',
  iron = '#37495a',
  steel = '#728899',
  rim = '#bacad0',
  light = C.ice;
export const glass = '#327287',
  lens = '#8ee9f6',
  mint = '#93e4b5',
  ochre = '#925629',
  brass = '#d7944f';
export const ember = '#ae3b27',
  blaze = '#ff7936',
  flame = '#ffd273',
  white = C.hot;

export function engrave() {
  const dots = Array<string>(EMBLEM_WIDTH * EMBLEM_HEIGHT).fill('');
  function rect(x: number, y: number, w: number, h: number, colour: string) {
    if (x < 1 || y < 1 || x + w >= EMBLEM_WIDTH || y + h >= EMBLEM_HEIGHT) {
      throw new RangeError('An ordnance mark needs a clear pixel for its outline');
    }
    for (let j = y; j < y + h; j++) dots.fill(colour, j * EMBLEM_WIDTH + x, j * EMBLEM_WIDTH + x + w);
  }
  const { box, line, circle, dot, bevel } = painter({ rect, icon: () => undefined }, { glyphs: {} });
  /** Constant bevel width gives the cases, the vehicle plating and the weapon housings one light. */
  function plate(x: number, y: number, w: number, h: number, face = steel, edge = rim, shade = iron, cut = 2) {
    bevel(x, y, w, h, cut, black, face);
    box(x + cut, y + 1, w - 2 * cut, 1, edge);
    box(x + 1, y + cut, 1, h - 2 * cut, edge);
    box(x + cut, y + h - 2, w - 2 * cut, 1, shade);
    box(x + w - 2, y + cut, 1, h - 2 * cut, shade);
  }
  /** Close the perimeter on the grid, then fill the interior by pairs of crossings. */
  function panel(colour: string, ...points: number[]) {
    const last = points.length - 2;
    let top = EMBLEM_HEIGHT,
      bottom = 0;
    for (let i = 0; i <= last; i += 2) {
      const prev = i === 0 ? last : i - 2;
      const y = points[i + 1]!;
      line(points[prev]!, points[prev + 1]!, points[i]!, y, colour);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const cuts: number[] = [];
    for (let y = top; y < bottom; y++) {
      cuts.length = 0;
      for (let i = 0; i <= last; i += 2) {
        const prev = i === 0 ? last : i - 2;
        const a = points[prev + 1]!,
          b = points[i + 1]!;
        if (y < Math.min(a, b) || y >= Math.max(a, b)) continue;
        const x = points[prev]!;
        cuts.push(Math.round(x + ((points[i]! - x) * (y - a)) / (b - a)));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) line(cuts[i]!, y, cuts[i + 1]!, y, colour);
    }
  }
  // Individual dots opt into hand hinting when a cue (such as a barrel opening) is under one HUD pixel wide.
  const hints = new Map<number, string>();
  const small = painter(
    {
      rect(x, y, w, h, colour) {
        if (x < 0 || y < 0 || x + w > 16 || y + h > 14) throw new RangeError('Ordnance mark outside the watch');
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) hints.set(j * 16 + i, colour);
      },
      icon: () => undefined,
    },
    { glyphs: {} },
  );
  return { dots, box, line, circle, dot, plate, panel, hints, small };
}

export type Plate = ReturnType<typeof engrave>;
