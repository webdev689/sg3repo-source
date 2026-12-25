// The hands that throw a frag or a beacon: pictures the gun kit drew, each shown from its moment in the throw. The
// rules own the timing, and once a hand lets go the world draws what it threw.
import { callClock } from '../ordnance/clock.ts';
import type { Edges } from '../scene/screen.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import { ease, mix } from '../scene/shared.ts';

/** From how many milliseconds into the throw a picture shows; then each of its pieces, in texels: its box from the
 *  crosshair (`x`, `y`, `w`, `h`) and its corner on the sheet. */
type Cel = readonly [number, ...(readonly [number, number, number, number, number, number])[]];
export type Throw = 'frag' | 'beacon';
type Cels = Record<Throw, readonly Cel[]>;

/** The table `derive_throws.py` makes: the skin tones' colours, and each throw's pictures in skin and in steel. */
export type ThrowTable = { readonly tones: readonly string[] } & Record<
  Throw,
  Record<'skin' | 'steel', readonly Cel[]>
>;

/** A tone's throws: its pictures' places, and the sheet they are on. */
export type Throws = Cels & { readonly sheet: ImageBitmap };

/** The tone the sheet of skin is drawn in. */
const drawnIn = 2;
/** The bionic hand's place among the tones. */
const bionic = 6;

/** Which of the two sheets tone `n` is on. */
export const throwSheet = (tone: number) => (tone === bionic ? 'steel' : 'skin');

const colours = (ramp: string) =>
  ramp.split(' ').map((hex) => {
    const n = parseInt(hex, 16);
    return ((0xff << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  });

/** Tone `tone`'s throws, off the sheet it is on: the skin's own colours alone change with the tone. */
export async function throwsOf(table: ThrowTable, sheet: ImageBitmap, tone: number): Promise<Throws> {
  const hand = throwSheet(tone);
  const cels = { frag: table.frag[hand], beacon: table.beacon[hand] };
  if (tone === bionic || tone === drawnIn) return { ...cels, sheet };
  const ctx = new OffscreenCanvas(sheet.width, sheet.height).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sheet, 0, 0);
  const image = ctx.getImageData(0, 0, sheet.width, sheet.height),
    pixels = new Uint32Array(image.data.buffer);
  const to = colours(table.tones[tone]!),
    ramp = new Map(colours(table.tones[drawnIn]!).map((colour, i) => [colour, to[i]!]));
  for (let i = 0; i < pixels.length; i++) pixels[i] = ramp.get(pixels[i]!) ?? pixels[i]!;
  return { ...cels, sheet: await createImageBitmap(image) };
}

/** Draws the hands `age` seconds into the throw `thrown`. */
export function drawThrow(
  ctx: OffscreenCanvasRenderingContext2D,
  e: Edges,
  throws: Throws,
  thrown: Throw,
  age: number,
): void {
  const cel = throws[thrown].findLast(([from]) => from <= age * 1000 + 1e-6);
  if (!cel) return;
  // On a taller screen the hands come up from its foot, and are level with the eye as they let go, where the rules
  // have the throw leave them.
  const since = age - (thrown === 'frag' ? fragClock : callClock).release;
  const level = ease((since + 0.24) / 0.14) * (1 - ease((since - 0.1) / 0.16));
  const [, ...pieces] = cel;
  ctx.save();
  ctx.translate(384 + e.x, Math.round(mix(e.h - 216, 216 + e.y, level)));
  for (const [x, y, w, h, u, v] of pieces) ctx.drawImage(throws.sheet, u, v, w, h, 4 * x, 4 * y, 4 * w, 4 * h);
  ctx.restore();
}
