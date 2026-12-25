// The ordnance weapons' pictures: every baked piece on one sheet, each pixel kept as what it is made of and how the
// light leaves it, and the cel they are put together on, so that fire shows on the steel and heat in the metal.
import { inflated, retryMs } from '../fetch.ts';

export type Rgb = readonly [number, number, number];
type Spot = readonly [number, number];
/** The ordnance weapons drawn here piece by piece. The Gatling has The Hollow Orbit's own sheets. */
export type OwnGun = 'Flamethrower' | 'Lobber';
export const isOwn = (gun: unknown): gun is OwnGun => gun === 'Flamethrower' || gun === 'Lobber';
/** Where a baked view opens and how far ahead of the eye, and its parts: rim, pilot light, dial, ladder. */
export interface Port {
  readonly mouth: Spot;
  readonly deep: number;
  readonly rim: number;
  readonly pilot?: Spot;
  readonly dial?: Spot;
  readonly ladder?: Spot;
}
/** Where the gun stands in a frame of a clip, then the hand on it, below zero for none, and where that is. */
export type Move = readonly [x: number, y: number, hand: number, hx: number, hy: number];

/** The sheet's own table (`tools/stargrim/derive_ordnance.py`). */
interface Table {
  readonly page: Spot;
  readonly at: Readonly<Record<string, readonly [number, number, number, number, number, number]>>;
  readonly ports: Readonly<Record<string, Port>>;
  readonly moves: Readonly<Record<string, readonly Move[]>>;
  /** The Lobber's own, where its hands differ. */
  readonly lobber: Readonly<Record<string, readonly Move[]>>;
  /** Where its drum is in each frame of a reload that has it in the hand, and how it is turned. */
  readonly drum: Readonly<Record<string, readonly [number, number, number]>>;
  readonly ramp: readonly (readonly string[])[];
  readonly steel: readonly number[];
  readonly icons: readonly (readonly [string, number, number])[];
}
export interface OrdnanceArt extends Omit<Table, 'ramp' | 'icons'> {
  readonly ramp: readonly (readonly Rgb[])[];
  readonly pixels: Uint8Array;
  /** Each weapon's side view, whole, and as the narrow inventory strip has it. */
  readonly icons: Readonly<Record<string, OffscreenCanvas>>;
}

/** What a pixel is made of. */
export const MADE = {
  plate: 1,
  copper: 2,
  amber: 3,
  rubber: 4,
  glass: 5,
  hot: 6,
  dial: 7,
  brass: 8,
  skin: 10,
} as const;

let sheet: OrdnanceArt | undefined;
let again = 0;
/** The sheet, asked for the first time anything needs it and undefined until it is here. */
export function ordnanceArt(): OrdnanceArt | undefined {
  if (!sheet && performance.now() >= again) {
    again = Infinity;
    inflated('mission/ordnance/arms').then(
      (data) => (sheet = opened(data)),
      (cause: unknown) => {
        again = performance.now() + retryMs;
        console.warn("Could not load the ordnance weapons' pictures:", cause);
      },
    );
  }
  return sheet;
}
const hex = (value: string): Rgb => {
  const whole = parseInt(value, 16);
  return [whole >> 16, (whole >> 8) & 255, whole & 255];
};
/** The sheet's table and the bytes behind it. */
export function tableOf(data: ArrayBuffer): { table: Table; from: number } {
  const from = new DataView(data).getUint32(0, true);
  return { table: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, from - 4))) as Table, from };
}
function picture(pixels: Uint8ClampedArray<ArrayBuffer>, wide: number, high: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(wide, high);
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, wide, high), 0, 0);
  return canvas;
}
function opened(data: ArrayBuffer): OrdnanceArt {
  const { table, from } = tableOf(data);
  const [w, h] = table.page;
  const pixels = new Uint8Array(data, from, w * h * 3);
  let at = from + pixels.length;
  const icons: Record<string, OffscreenCanvas> = {};
  for (const [name, wide, high] of table.icons) {
    const size = wide * high * 4;
    icons[name] = picture(new Uint8ClampedArray(data.slice(at, at + size)), wide, high);
    at += size;
  }
  return { ...table, ramp: table.ramp.map((shades) => shades.map(hex)), pixels, icons };
}

/** A weapon's or the pack's side view, once the sheet is here: `Small` for the narrow strip. */
export const ordnanceIcon = (name: OwnGun, small = false): OffscreenCanvas | undefined =>
  ordnanceArt()?.icons[name + (small ? 'Small' : '')];

/** What a weapon makes of one pixel: its colour, and what heat or a lamp of its own adds. */
export interface Ink {
  col: Rgb;
  add: Rgb;
}
export const DARK: Rgb = [0, 0, 0];
/** Decides a pixel that is more than its material: `made` of what, how light (`step` of 16), its gauge, and where. */
export type Look = (made: number, step: number, gauge: number, x: number, y: number, ink: Ink) => void;

/** Figures three wide and five high, for a glass, a hub or a ladder. */
const FONT: Readonly<Record<string, readonly number[]>> = {
  0: [7, 5, 5, 5, 7],
  1: [2, 6, 2, 2, 7],
  2: [7, 1, 7, 4, 7],
  3: [7, 1, 3, 1, 7],
  4: [5, 5, 7, 1, 1],
  5: [7, 4, 7, 1, 7],
  6: [7, 4, 7, 5, 7],
  7: [7, 1, 2, 2, 2],
  8: [7, 5, 7, 5, 7],
  9: [7, 5, 7, 1, 7],
  '-': [0, 0, 7, 0, 0],
};

/** A picture being put together out of the sheet's pieces. */
export class Board {
  readonly wide: number;
  readonly high: number;
  readonly out: Uint8ClampedArray<ArrayBuffer>;
  /** How brightly fire lights what is laid, 0 to 1 and a little more. */
  glow = 0;
  /** The shades of the hands' skin (`Armory.beacon`), or none for steel. */
  skin: readonly number[] | null = null;
  private readonly ink: Ink = { col: DARK, add: DARK };
  constructor(wide = 192, high = 108) {
    [this.wide, this.high] = [wide, high];
    this.out = new Uint8ClampedArray(wide * high * 4);
  }
  /** Lays a piece where the sheet has it, moved by `dx`, `dy`. `near` lays only what stands before the hand. */
  lay(art: OrdnanceArt, name: string, dx: number, dy: number, look?: Look, near = false): void {
    const { pixels, ramp, steel, page } = art;
    const { ink, wide, high, glow, skin, out } = this;
    const [ax, ay, w, h, ox, oy] = art.at[name]!;
    // Tens of thousands of pixels are laid each frame, so nothing is made for each of them, not even a pair.
    const hand: [number, number, number] = [0, 0, 0];
    const [left, top] = [ox + dx, oy + dy];
    const [from, to] = [Math.max(0, -left), Math.min(w, wide - left)];
    for (let j = Math.max(0, -top); j < Math.min(h, high - top); j++) {
      const y = j + top;
      let at = ((ay + j) * page[0] + ax + from) * 3,
        o = (y * wide + left + from) * 4;
      for (let i = from; i < to; i++, at += 3, o += 4) {
        const red = pixels[at]!,
          green = pixels[at + 1]!,
          blue = pixels[at + 2]!;
        if ((red === 255 && green === 255 && blue === 255) || (near && !(blue & 1))) continue;
        const made = red >> 4,
          step = red & 15;
        ink.add = DARK;
        if (made === MADE.skin) {
          const shade = skin?.[step + 1] ?? steel[green >> 4]! * 0x10101;
          hand[0] = shade & 255;
          hand[1] = (shade >> 8) & 255;
          hand[2] = (shade >> 16) & 255;
          ink.col = hand;
        } else {
          ink.col = ramp[made]![step >> 1]!;
          look?.(made, step, green / 255, i + left, y, ink);
        }
        const lit = Math.floor(((blue & 254) / 255) * glow * 7 + 0.5) / 7;
        const { col, add } = ink;
        out[o] = col[0] * (1 + lit * 1.25) + lit * 34 + add[0];
        out[o + 1] = col[1] * (1 + lit * 0.62) + lit * 11 + add[1];
        out[o + 2] = col[2] * (1 + lit * 0.2) + lit * 2 + add[2];
        out[o + 3] = 255;
      }
    }
  }
  dot(x: number, y: number, col: Rgb): void {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i < 0 || j < 0 || i >= this.wide || j >= this.high) return;
    const o = (j * this.wide + i) * 4;
    this.out[o] = col[0];
    this.out[o + 1] = col[1];
    this.out[o + 2] = col[2];
    this.out[o + 3] = 255;
  }
  /** Writes `text` from its top left, on a dark `rim` where it must stand off what is behind it. */
  figures(text: string, x: number, y: number, col: Rgb, rim?: Rgb): void {
    const each = (put: (i: number, j: number) => void) => {
      for (const [n, char] of [...text].entries())
        for (const [j, row] of FONT[char]!.entries())
          for (let i = 0; i < 3; i++) if ((row >> (2 - i)) & 1) put(x + n * 4 + i, y + j);
    };
    if (rim)
      each((i, j) => {
        for (let k = 0; k < 9; k++) this.dot(i + (k % 3) - 1, j + Math.floor(k / 3) - 1, rim);
      });
    each((i, j) => this.dot(i, j, col));
  }
}

/** The colours fire goes through, from the last of it to the hottest. */
export const FIRE: readonly Rgb[] = [
  [92, 28, 16],
  [196, 62, 18],
  [244, 118, 28],
  [255, 178, 62],
  [255, 228, 140],
  [255, 252, 226],
];
const scatter = (i: number, j: number) => Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
const mix = (from: number, to: number, by: number) => from + (to - from) * by;
/** Smooth noise, 0 to 1, for flames, smoke and a hand that shakes. */
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j];
  return mix(mix(scatter(i, j), scatter(i + 1, j), u), mix(scatter(i, j + 1), scatter(i + 1, j + 1), u), v);
}

const packs: (OffscreenCanvas | undefined)[] = [];
/** The Ordnance Pack as the link builds it, a lamp lit for each of the `charges` of its four refills left. */
export function packPicture(charges = 4): OffscreenCanvas | undefined {
  const art = ordnanceArt();
  if (!art) return;
  return (packs[charges] ??= drawPack(art, charges));
}
function drawPack(art: OrdnanceArt, charges: number): OffscreenCanvas {
  const [, , , , ox, oy] = art.at['pack']!;
  const board = new Board(172, 75);
  board.lay(art, 'pack', 58 - ox, -oy, (made, step, gauge, _x, _y, ink) => {
    if (made === MADE.glass && Math.floor(gauge * 4) < charges)
      ink.col = art.ramp[MADE.amber]![Math.min(6, (step >> 1) + 1)]!;
  });
  return picture(board.out, 172, 75);
}
