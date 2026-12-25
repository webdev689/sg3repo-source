// The HUD's pixel painter, as the typed painter at the top of The Hollow Orbit's `arms/arms.js` draws it: every mark is
// whole rectangles on the 768×432 grid, its text in the Signal bitmap font.

/** The HUD's colours. */
export const C = {
  ink: '#050911',
  glass: '#07101bdf',
  night: '#101624',
  steel: '#354154',
  lip: '#505e71',
  blue: '#9ba7b7',
  cloud: '#c4cbd0',
  hot: '#fff5d7',
  ice: '#ecf8fb',
  gold: '#f5c580',
  amber: '#c38d53',
  teal: '#77e6d0',
  blood: '#ed5146',
  warn: '#ff8261',
  alert: '#ff4d43',
};

/** What the painter paints with: a filled rectangle, and a weapon icon from the small strip. */
export interface Ink {
  rect: (x: number, y: number, w: number, h: number, c: string) => void;
  icon: (i: number, x: number, y: number, flip?: boolean) => void;
}

/** The Signal font: each glyph's seven rows, five bits each, the leftmost the highest. */
export interface Signal {
  glyphs: Record<string, { rows: number[] } | undefined>;
}

/** The painter `painter` gives. */
export type Painter = ReturnType<typeof painter>;

/** A whole turn, radians. */
export const TAU = Math.PI * 2;
/** `v` held between `a` and `b`. */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const inGlyph = (row: number, i: number) => (row & (16 >> i)) !== 0;
const inMask = (row: string, i: number) => row[i] === '#';

/** The HUD's marks, painted with `ink`, its text in `signal`. */
export function painter(ink: Ink, signal: Signal) {
  const round = Math.round;
  function box(x: number, y: number, w: number, h: number, c: string) {
    if (w > 0 && h > 0) ink.rect(round(x), round(y), round(w), round(h), c);
  }
  function dot(x: number, y: number, c: string) {
    box(x, y, 1, 1, c);
  }
  function line(x: number, y: number, X: number, Y: number, c: string) {
    x = round(x);
    y = round(y);
    X = round(X);
    Y = round(Y);
    if (x === X) {
      box(x, Math.min(y, Y), 1, Math.abs(Y - y) + 1, c);
      return;
    }
    if (y === Y) {
      box(Math.min(x, X), y, Math.abs(X - x) + 1, 1, c);
      return;
    }
    const n = Math.max(Math.abs(X - x), Math.abs(Y - y));
    for (let i = 0; i <= n; i++) dot(x + ((X - x) * i) / n, y + ((Y - y) * i) / n, c);
  }
  /** The marked cells of `rows`, each run along a row, and down the rows below it that are the same, as one box. */
  function cells<R>(
    x: number,
    y: number,
    rows: readonly R[],
    wide: number,
    marked: (row: R, i: number) => boolean,
    c: string,
    k: number,
  ) {
    for (let j = 0, high = 1; j < rows.length; j += high) {
      const row = rows[j]!;
      for (high = 1; rows[j + high] === row;) high++;
      for (let i = 0, from = -1; i <= wide; i++) {
        if (i < wide && marked(row, i)) from = from < 0 ? i : from;
        else if (from >= 0) {
          box(x + from * k, y + j * k, k * (i - from), k * high, c);
          from = -1;
        }
      }
    }
  }
  function text(str: string, x: number, y: number, c = C.hot, k = 1, align = 0, shadow = false, tracking = 1): void {
    const w = (str.length * (5 + tracking) - tracking) * k;
    x = round(x - w * align);
    if (shadow) text(str, x + 1, y + 1, C.ink, k, 0, false, tracking);
    for (const letter of str.toUpperCase()) {
      const rows = signal.glyphs[letter]?.rows;
      if (rows) cells(x, y, rows, 5, inGlyph, c, k);
      x += (5 + tracking) * k;
    }
  }
  function arc(cx: number, cy: number, r: number, a: number, b: number, c: string, dash = 0) {
    const n = Math.ceil(Math.abs(b - a) * r * 1.7);
    for (let i = 0; i <= n; i++) {
      if (dash && Math.floor(i / dash) % 2) continue;
      const f = a + ((b - a) * i) / n;
      dot(cx + r * Math.sin(f), cy - r * Math.cos(f), c);
    }
  }
  function circle(cx: number, cy: number, r: number, c: string) {
    for (let i = -r; i <= r; i++) {
      const d = Math.floor(Math.sqrt(r * r - i * i));
      box(cx - d, cy + i, d * 2 + 1, 1, c);
    }
  }
  function bevel(x: number, y: number, w: number, h: number, m: number, outer: string, inside: string, shine = false) {
    // Between its corners every row is alike, so they are laid as one.
    for (let i = 0, high = 1; i < h; i += high) {
      const d = Math.max(0, m - Math.min(i, h - 1 - i));
      high = i > 0 && i >= m ? Math.max(1, h - 2 * i) : 1;
      box(x + d, y + i, w - 2 * d, high, i === 0 || i === h - 1 ? outer : inside);
      if (i > 0 && i < h - 1) {
        box(x + d, y + i, 1, high, outer);
        box(x + w - d - 1, y + i, 1, high, outer);
      }
    }
    if (shine) {
      box(x + m, y + 1, w - 2 * m, 1, C.lip);
      box(x + m + 1, y + 1, Math.floor(w * 0.16), 1, C.blue);
      line(x + 1, y + m, x + m, y + 1, C.lip);
      box(x + m, y + h - 2, w - 2 * m, 1, C.steel);
    }
  }
  function mask(x: number, y: number, rows: readonly string[], c: string, k = 1) {
    cells(x, y, rows, rows[0]!.length, inMask, c, k);
  }
  return { box, dot, line, text, arc, circle, bevel, mask, icon: ink.icon };
}
