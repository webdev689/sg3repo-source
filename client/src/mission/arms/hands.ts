// The hands the gun kit drew with no gun in them: the throws, the climb and the wrist map. One sheet of skin and one of
// steel hold every picture, and a table says when each shows and where its pieces go.

import { clamp } from './painter.ts';
import type { Throwable } from '../../../../shared/crew/supplies.ts';

/** From where in its act a picture shows; then each of its pieces, in texels: its box from the crosshair (`x`, `y`,
 *  `w`, `h`) and its corner on the sheet. */
export type Cel = readonly [number, ...(readonly [number, number, number, number, number, number])[]];
type Act = Readonly<Record<'skin' | 'steel', readonly Cel[]>>;
export type Throw = Throwable | 'beacon';

/** The table `derive_hands.py` makes: the skin tones' colours, and each act's pictures. A throw's and the tap's start
 *  at milliseconds, the climbs' at ticks, and the watch arm's at thousandths of the way up. */
export interface HandTable extends Readonly<Record<Throw, Act>> {
  readonly tones: readonly string[];
  /** `sill` is how far under the crosshair the edge was as each picture was drawn. */
  readonly climb: Act & { readonly sill: readonly number[] };
  readonly mantle: HandTable['climb'];
  /** `glass` is the middle of the watch's glass in each picture, and how far the watch is turned, in radians. */
  readonly arm: Act & { readonly glass: readonly (readonly [number, number, number])[] };
  readonly tap: Act;
}

/** A tone's hands: the table, which of its two sets of pictures, and the sheet they are on. */
export interface Hands {
  readonly table: HandTable;
  readonly made: 'skin' | 'steel';
  readonly sheet: ImageBitmap;
}

/** The tone the sheet of skin is drawn in. */
const drawnIn = 2;
/** The bionic hand's place among the tones. */
const bionic = 6;

/** The tone `n` names: 'Bionic' steel, a skin tone 0 to 6, else 2. */
export const getTone = (n: unknown) =>
  n === 'Bionic' ? bionic : Number.isInteger(n) ? clamp(n as number, 0, bionic) : drawnIn;

/** Which of the two sheets tone `n` is on. */
export const handSheet = (tone: number) => (tone === bionic ? 'steel' : 'skin');

const colours = (ramp: string) =>
  ramp.split(' ').map((hex) => {
    const n = parseInt(hex, 16);
    return ((0xff << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  });

/** Tone `tone`'s hands, off the sheet they are on: the skin's own colours alone change with the tone. */
export async function handsOf(table: HandTable, sheet: ImageBitmap, tone: number): Promise<Hands> {
  const made = handSheet(tone);
  if (tone === bionic || tone === drawnIn) return { table, made, sheet };
  const ctx = new OffscreenCanvas(sheet.width, sheet.height).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sheet, 0, 0);
  const image = ctx.getImageData(0, 0, sheet.width, sheet.height),
    pixels = new Uint32Array(image.data.buffer);
  const to = colours(table.tones[tone]!),
    ramp = new Map(colours(table.tones[drawnIn]!).map((colour, i) => [colour, to[i]!]));
  for (let i = 0; i < pixels.length; i++) pixels[i] = ramp.get(pixels[i]!) ?? pixels[i]!;
  return { table, made, sheet: await createImageBitmap(image) };
}

type Acts = Exclude<keyof HandTable, 'tones'>;

/** Which of `act`'s pictures shows `at` into it: -1 before the first. */
export const showing = ({ table, made }: Hands, act: Acts, at: number) =>
  table[act][made].findLastIndex(([from]) => from <= at + 1e-6);

/** Draws picture `i` of `act` with its crosshair at `x`, `y`, a texel `scale` wide. */
export function drawHands(
  ctx: OffscreenCanvasRenderingContext2D,
  { table, made, sheet }: Hands,
  act: Acts,
  i: number,
  x: number,
  y: number,
  scale = 4,
): void {
  const [, ...pieces] = table[act][made][i] ?? [0];
  for (const [left, top, w, h, u, v] of pieces)
    ctx.drawImage(sheet, u, v, w, h, x + scale * left, y + scale * top, scale * w, scale * h);
}
