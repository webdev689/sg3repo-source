// The ordnance weapons' pictures, as the gun kit drew them (`tools/guns/ordnance.cjs`): all on one sheet, each pixel
// kept as what it is made of and how the light leaves it, and the cel they are laid on, so that a gauge can run, fire
// show on the steel and heat in the metal.
import type { HeavyGun } from '../../rules/ordnance.ts';
import { inflated, retryMs } from '../fetch.ts';
import { MADE, prepareOrdnanceLight } from './ordnanceLight.ts';
import { finishOrdnance, wrist } from './ordnanceFinish.ts';

export type Rgb = readonly [number, number, number];
type Spot = readonly [number, number];
/** The ordnance weapons whose soldier `heavySoldier.ts` draws. The Gatling's is with the rifles'. */
export type OwnGun = 'Flamethrower' | 'Lobber';
export const isOwn = (gun: unknown): gun is OwnGun => gun === 'Flamethrower' || gun === 'Lobber';
/** How long the lens the weapons are drawn through is, in the pixels of the cel. */
export const LENS = 134;
/** Where a picture's muzzle opens on the cel, how far ahead of the eye and how wide, how far the gun is turned over,
 *  and where its own parts are: the dial or the counter, the pilot light, the seat of its tank, the drum's hub, the
 *  sight's glass, and the clear run between the ladder's posts. */
export interface Port {
  readonly mouth: Spot;
  readonly deep: number;
  readonly rim: number;
  readonly roll: number;
  readonly dial?: Spot;
  readonly pilot?: Spot;
  readonly seat?: Spot;
  readonly hub?: Spot;
  /** How far a loose drum has turned, where the gun it left has not. */
  readonly turned?: number;
  readonly glass?: Spot;
  readonly ladder?: Spot;
}
/** A picture's place: `x`, `y`, `w` and `h` on the sheet, then where its corner stands on the cel. */
export type Place = readonly [number, number, number, number, number, number];
/** One weapon: at the `ready`, in `aim`, turning (`spin`, `brace`, `turn`) and through its reload (`load0` on), in
 *  hands of skin and of steel; how long each picture of the reload stands, in shares of the whole; and the first of
 *  them with the new load in it. */
export interface Weapon {
  readonly ms: readonly number[];
  readonly full: number;
  readonly cels: Readonly<Record<'skin' | 'steel', Readonly<Record<string, Place>>>>;
  readonly ports: Readonly<Record<string, Port>>;
}
/** The sheet's own table (`tools/stargrim/derive_ordnance.py`): each stuff's and each hand's sixteen shades. */
interface Table {
  readonly page: Spot;
  readonly guns: Readonly<Record<HeavyGun, Weapon>>;
  readonly ramp: readonly string[];
  readonly hands: readonly string[];
  readonly icons: readonly (readonly [string, number, number])[];
}
export interface OrdnanceArt extends Omit<Table, 'ramp' | 'hands' | 'icons'> {
  readonly ramp: readonly (readonly Rgb[])[];
  readonly hands: readonly (readonly Rgb[])[];
  /** Three planes of the page: stuff and shade, gauge, and light. */
  readonly pixels: Uint8Array;
  readonly held?: ReadonlyMap<Place, Uint8Array>;
  /** Each weapon's side view, whole and as the narrow inventory strip has it, and the pack's by its charges. */
  readonly icons: Readonly<Record<string, OffscreenCanvas>>;
}

export { MADE };

let sheet: OrdnanceArt | undefined;
let again = 0;
/** The sheet, asked for the first time anything needs it and undefined until it is here. */
export function ordnanceArt(): OrdnanceArt | undefined {
  if (!sheet && performance.now() >= again) {
    again = Infinity;
    inflated('mission/ordnance/arms').then(
      (data) => (sheet = openOrdnance(data)),
      (cause: unknown) => {
        again = performance.now() + retryMs;
        console.warn("Could not load the ordnance weapons' pictures:", cause);
      },
    );
  }
  return sheet;
}
const shades = (row: string): Rgb[] =>
  row.split(' ').map((hex) => {
    const whole = parseInt(hex, 16);
    return [whole >> 16, (whole >> 8) & 255, whole & 255];
  });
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
export function openOrdnance(data: ArrayBuffer): OrdnanceArt {
  const { table, from } = tableOf(data);
  const [w, h] = table.page;
  const pixels = new Uint8Array(data, from, w * h * 3);
  let at = from + pixels.length;
  const icons: Record<string, OffscreenCanvas> = {};
  const finish = finishOrdnance(table.ramp, shades);
  for (const [name, wide, high] of table.icons) {
    const size = wide * high * 4;
    const rgba = new Uint8ClampedArray(data.slice(at, at + size));
    if (!name.startsWith('Pack')) {
      const texels = new Uint32Array(rgba.buffer);
      for (let i = 0; i < texels.length; i++) texels[i] = finish.icons.get(texels[i]!) ?? texels[i]!;
    }
    icons[name] = picture(rgba, wide, high);
    at += size;
  }
  const held = prepareOrdnanceLight({ ...table, pixels });
  const hands = table.hands.map((row, i) => shades(i === 6 ? wrist : row));
  return { ...table, held, ramp: finish.ramp, hands, pixels, icons };
}

/** A weapon's side view, once the sheet is here: `small` for the narrow strip. */
export const ordnanceIcon = (name: HeavyGun, small = false): OffscreenCanvas | undefined =>
  ordnanceArt()?.icons[name + (small ? 'Small' : '')];
/** The Ordnance Pack as the link builds it, a lamp lit for each of the `charges` of its four refills left. */
export const packPicture = (charges = 4): OffscreenCanvas | undefined => ordnanceArt()?.icons['Pack' + charges];

/** What a weapon makes of one pixel: its colour, and what heat or a lamp of its own adds. */
export interface Ink {
  /** Omit a part replaced by a live sight without cutting into a flash behind the weapon. */
  hide?: boolean;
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

/** Whether figure `text` has ink `i` across and `j` down from its top left. */
export const inked = (text: string, i: number, j: number) =>
  i >= 0 && i % 4 < 3 && (((FONT[text[i >> 2]!]?.[j] ?? 0) >> (2 - (i % 4))) & 1) === 1;

// The baked light plane tells how exposed a face is. A high steel step or a brass lip
// catches more reflected colour than a rubber grip. Keep outlines, hands and gauges unchanged.
// Index by the sheet's exact packed material/shade byte and the four-bit exposure.
const reflection = new Uint8Array(256 * 16);
for (const [material, gain] of [
  [MADE.steel, 36],
  [MADE.brass, 29],
  [MADE.rubber, 6],
] as const)
  for (let step = 3; step < 16; step++)
    for (let light = 1; light < 16; light++)
      reflection[(material << 8) | (step << 4) | light] = Math.round(gain * ((step - 2) / 13) * (light / 15));

/** The cel a weapon is put together on. */
export class Board {
  readonly wide: number;
  readonly high: number;
  readonly out: Uint8ClampedArray<ArrayBuffer>;
  /** Keep the authored hands, gauges and live marks untouched when refining the weapon's contours. */
  readonly protectedMask: Uint8Array;
  readonly material: Uint8Array;
  /** A reload carries live controls through the contour pass, including the drum's brass rounds. */
  reloading = false;
  /** How brightly fire lights what is laid, 0 to 1 and a little more. */
  glow = 0;
  spill: Rgb = DARK;
  private readonly lit = new Float64Array(16);
  private lastGlow = 0;
  /** Whose hands hold it, by their skin tone. */
  tone = 0;
  private readonly ink: Ink = { col: DARK, add: DARK };
  constructor(wide = 192, high = 108) {
    [this.wide, this.high] = [wide, high];
    this.out = new Uint8ClampedArray(wide * high * 4);
    this.protectedMask = new Uint8Array(wide * high);
    this.material = new Uint8Array(wide * high).fill(255);
  }
  /** Lays the picture at `place`, moved by `dx`, `dy`. */
  lay(
    { pixels, ramp, hands, page, held }: OrdnanceArt,
    place: Place,
    dx: number,
    dy: number,
    look: Look,
    right = Infinity,
  ): void {
    const { ink, wide, high, glow, out, spill } = this;
    if (glow !== this.lastGlow) {
      this.lastGlow = glow;
      for (let l = 0; l < 16; l++) this.lit[l] = Math.floor((l / 15) * glow * 7 + 0.5) / 7;
    }
    const reflected = spill[0] + spill[1] + spill[2] > 0;
    const [ax, ay, w, h, ox, oy] = place;
    const plane = page[0] * page[1];
    const hand = hands[this.tone]!;
    const tile = held?.get(place) ?? pixels;
    const [left, top] = [ox + dx, oy + dy];
    const [from, to] = [Math.max(0, -left), Math.min(w, wide - left, right - ox)];
    for (let j = Math.max(0, -top); j < Math.min(h, high - top); j++) {
      const y = j + top;
      let at = (ay + j) * page[0] + ax + from,
        packed = tile === pixels ? at : j * w + from,
        o = (y * wide + left + from) * 4;
      for (let i = from; i < to; i++, at++, packed++, o += 4) {
        const is = tile[packed]!,
          light = pixels[at + 2 * plane]!;
        if (light === 255) continue;
        const made = is >> 4,
          shade = is & 15;
        this.protectedMask[o >> 2] = +(
          made === MADE.skin ||
          made === MADE.gauge ||
          made === MADE.dial ||
          (this.reloading && pixels[at + plane] !== 0)
        );
        ink.add = DARK;
        if (made === MADE.skin) ink.col = hand[shade]!;
        else {
          ink.col = ramp[made]![shade]!;
          ink.hide = false;
          look(made, shade, pixels[at + plane]! / 255, i + left, y, ink);
          if (ink.hide) continue;
        }
        this.material[o >> 2] = is;
        const lit = this.lit[light]!;
        const bounce = reflected ? reflection[(is << 4) | light]! : 0;
        const { col, add } = ink;
        out[o] = col[0] * (1 + lit * 1.25) + lit * 34 + add[0] + bounce * spill[0];
        out[o + 1] = col[1] * (1 + lit * 0.62) + lit * 11 + add[1] + bounce * spill[1];
        out[o + 2] = col[2] * (1 + lit * 0.2) + lit * 2 + add[2] + bounce * spill[2];
        out[o + 3] = 255;
      }
    }
  }
  dot(x: number, y: number, col: Rgb): void {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i < 0 || j < 0 || i >= this.wide || j >= this.high) return;
    const o = (j * this.wide + i) * 4;
    this.protectedMask[o >> 2] = 1;
    this.material[o >> 2] = 255;
    this.out[o] = col[0];
    this.out[o + 1] = col[1];
    this.out[o + 2] = col[2];
    this.out[o + 3] = 255;
  }
  /** Writes `text` from its top left, on a dark `rim` where it must stand off what is behind it. */
  figures(text: string, x: number, y: number, col: Rgb, rim?: Rgb): void {
    const each = (put: (i: number, j: number) => void) => {
      for (let j = 0; j < 5; j++) for (let i = 0; i < text.length * 4; i++) if (inked(text, i, j)) put(x + i, y + j);
    };
    if (rim)
      each((i, j) => {
        for (let k = 0; k < 9; k++) this.dot(i + (k % 3) - 1, j + Math.floor(k / 3) - 1, rim);
      });
    each((i, j) => this.dot(i, j, col));
  }
}

/** A gauge's figures, and its figures when they warn. */
export const [MINT, RED]: readonly [Rgb, Rgb] = [
  [138, 245, 226],
  [255, 110, 72],
];
/** A point of the cel, from the middle of a glass or a dial that is turned over by `roll`, as it lies on it. */
export function upright(x: number, y: number, roll: number): Spot {
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  return [x * c - y * s, x * s + y * c];
}
/** Whether `text` has ink at that point, written across the middle of the glass. */
export function shown(text: string, x: number, y: number, roll: number): boolean {
  const [i, j] = upright(x, y, roll);
  return inked(text, Math.round(i + text.length * 2 - 1), Math.round(j) + 2);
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
