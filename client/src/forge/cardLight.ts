// A shot's light on a figure's card, kept to the palette: each texel climbs its own ramp by the light's lift, a share
// of texels set by an ordered dither shows the shot's ramp at that step instead (the light's tint), and the weapon's
// own glowing texels, those in the shot's ramp, climb by the flare beyond. A texel off the palette is left as it is.
// A blade's element pulses the same way: its texels climb their own ramp by the pulse's steps, a share of them one
// step more by the dither. The card's shader does both per texel (`CARD_LIGHT_WGSL`); `litIndex` and `pulsedIndex`
// are the same rules, step for step.
import { type Palette, STEPS } from './palette.ts';
import { WEAPON_PART } from './stack.ts';

/** How a shot's light falls on a card: steps up, the share tinted, and the weapon's glow's steps beyond. */
export interface CardLit {
  readonly lift: number;
  readonly tint: number;
  readonly flare: number;
}
export const UNLIT: CardLit = { lift: 0, tint: 0, flare: 0 };
/** The palette's colours a shader reads: 256 rows of red, green and blue from 0 to 255. */
export const PALETTE_FLOATS = 256 * 4;
/** A two by two ordered dither: the order its four texels are tinted in. */
const DITHER = [0, 2, 3, 1] as const;

/** The palette packed as the card's shader reads it, its ramps in their order. */
export function packPalette(palette: Palette): Float32Array {
  const values = new Float32Array(PALETTE_FLOATS);
  [...palette.values()].flat().forEach((rgb, index) => values.set([...rgb, 1], index * 4));
  return values;
}

/** The palette's index of the colour `index` shows lit by `lit`, a texel of part `part` at card pixel `pixel`, the
 *  shot's ramp the `shot`th. */
export function litIndex(index: number, part: number, pixel: readonly [number, number], lit: CardLit, shot: number) {
  if (lit.lift <= 0 && lit.flare <= 0) return index;
  const ramp = Math.floor(index / STEPS);
  const flare = part === WEAPON_PART && ramp === shot ? lit.flare : 0;
  const step = Math.min(STEPS - 1, (index % STEPS) + lit.lift + flare);
  const tinted = ((DITHER[(pixel[1] & 1) * 2 + (pixel[0] & 1)] ?? 0) + 0.5) / 4 < lit.tint;
  return (tinted ? shot : ramp) * STEPS + step;
}

/** The palette's index of the colour `index` shows on a blade's element lifted `steps` by its pulse, at card pixel
 *  `pixel`: the whole steps, and one more on the dither's share of the rest. */
export function pulsedIndex(index: number, pixel: readonly [number, number], steps: number) {
  if (steps <= 0) return index;
  const whole = Math.floor(steps);
  const more = ((DITHER[(pixel[1] & 1) * 2 + (pixel[0] & 1)] ?? 0) + 0.5) / 4 < steps - whole ? 1 : 0;
  return Math.floor(index / STEPS) * STEPS + Math.min(STEPS - 1, (index % STEPS) + whole + more);
}

/** The light's and the pulse's rules in the card's shader: `palette` bound beside the scene, `card.lit` the light's
 *  lift, tint, flare and the shot's ramp, `card.glow` the element's mark and the pulse's steps. */
export const CARD_LIGHT_WGSL = /* wgsl */ `
@group(0) @binding(1) var<uniform> palette: array<vec4f, 256>;
const DITHER = array<i32, 4>(0, 2, 3, 1);

fn palette_index(colour: vec4f) -> i32 {
  let bytes = round(colour.rgb * 255.0);
  for (var index = 0; index < 256; index++) {
    if (all(palette[index].rgb == bytes)) { return index; }
  }
  return -1;
}

fn pulsed(colour: vec4f, tone: i32, pixel: vec2i) -> vec4f {
  let steps = card.glow.y;
  if (card.glow.x <= 0.0 || tone != i32(card.glow.x) || steps <= 0.0) { return colour; }
  let found = palette_index(colour);
  if (found < 0) { return colour; }
  let whole = i32(floor(steps));
  let more = select(0, 1, (f32(DITHER[(pixel.y & 1) * 2 + (pixel.x & 1)]) + 0.5) / 4.0 < steps - f32(whole));
  return vec4f(palette[found / 16 * 16 + min(found % 16 + whole + more, 15)].rgb / 255.0, colour.a);
}

fn shot_lit(colour: vec4f, part: i32, pixel: vec2i) -> vec4f {
  let lift = i32(card.lit.x);
  let flare = i32(card.lit.z);
  if (lift <= 0 && flare <= 0) { return colour; }
  let found = palette_index(colour);
  if (found < 0) { return colour; }
  let ramp = found / 16;
  let shot = i32(card.lit.w);
  var step = found % 16 + lift;
  if (part == ${WEAPON_PART} && ramp == shot) { step += flare; }
  let tinted = (f32(DITHER[(pixel.y & 1) * 2 + (pixel.x & 1)]) + 0.5) / 4.0 < card.lit.y;
  return vec4f(palette[select(ramp, shot, tinted) * 16 + min(step, 15)].rgb / 255.0, colour.a);
}
`;
