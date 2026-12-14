// How a figure's layers stack into one picture, texel by texel, as No Shores' figures stack them: the nearest texel
// shows, a layer's order bringing it nearer where it meets another on one part of the body, armour over the cloth
// under it by its cover, and a worn layer kept under what hangs over it. Skin on a part a worn layer hides is left
// out before it is weighed, so it never shows through what is worn however the body bends. The card's shader does
// this on the GPU (`stackShader.ts`, line for line); this is the same law on the processor, where the tests hold it.
import type { Cell } from './looks.ts';
import type { Palette, Rgb } from './palette.ts';

/** The parts of the body a depth strip's blue names. */
export const PART = { none: 0, torso: 1, armLeft: 2, armRight: 3, head: 6, footLeft: 7, footRight: 8 } as const;
/** A weapon, and what hangs free of the body (a hood, a strap's tail). */
export const WEAPON_PART = 9;
export const DRAPE_PART = 10;
/** What a drape never hangs over: the limbs and a weapon. */
const NO_HANG = new Set<number>([PART.armLeft, PART.armRight, PART.footLeft, PART.footRight, WEAPON_PART]);
/** No texel yet: farther than any a 16-bit depth can say. */
export const FAR = 0x7fffffff;

/** Whether two layers' orders weigh where their texels meet: on one part (a shirt and the armour over it), or a drape
 *  over what it hangs over, never over a limb or a weapon, nor anything over a weapon. */
export function ordersMeet(first: number, second: number): boolean {
  if (first === PART.none || second === PART.none) return true;
  if (first === WEAPON_PART || second === WEAPON_PART) return false;
  if (first === second) return true;
  if (first === DRAPE_PART) return !NO_HANG.has(second);
  if (second === DRAPE_PART) return !NO_HANG.has(first);
  return false;
}

/** The nearest texel at one pixel so far, and what decides whether another is drawn over it. */
export interface Best {
  lies: number;
  order: number;
  cover: number;
  under: number;
  part: number;
  /** The nearest texel of what is worn on the body (no drape, no layer kept under), FAR where there is none. */
  worn: number;
}

export const emptyBest = (): Best => ({ lies: FAR, order: 0, cover: 0, under: 0, part: 0, worn: FAR });

/** A layer's texel as it is weighed: how far it lies (depth units, nearer smaller), its part, and its layer's order,
 *  cover and under (depth units). */
export interface Texel {
  readonly lies: number;
  readonly part: number;
  readonly order: number;
  readonly cover: number;
  readonly under: number;
}

/** Whether `texel` is drawn over the best so far at its pixel, `best` taking it if so. `outside` is a view from the
 *  side round to the back, where a drape shows only its outside. Layers are weighed bottom first. */
export function weigh(best: Best, texel: Texel, outside: boolean): boolean {
  const { lies, part, order, cover, under } = texel;
  if (part !== DRAPE_PART && under === 0 && lies < best.worn) best.worn = lies;
  if (best.lies !== FAR) {
    const meet = ordersMeet(part, best.part);
    let mine = meet ? order : 0;
    let theirs = meet ? best.order : 0;
    if (part === PART.torso && best.part === PART.torso) {
      if (cover > 0 && best.order < order) mine = cover;
      else if (best.cover > 0 && order < best.order) theirs = best.cover;
    }
    const onBody = (depth: number) => best.worn !== FAR && depth < best.worn;
    const over = (depth: number) => outside || onBody(depth);
    const bare = best.worn === FAR;
    let wins: boolean | null = null;
    if (part === DRAPE_PART && best.under > 0) {
      if (order <= best.order) {
        if (onBody(best.lies)) wins = false;
        else if (bare) theirs += best.under;
      } else if (over(lies)) wins = true;
    }
    if (best.part === DRAPE_PART && under > 0) {
      if (order >= best.order) {
        if (onBody(lies)) wins = true;
        else if (bare) mine += under;
      } else if (over(best.lies)) wins = false;
    }
    if (wins === false || (wins === null && lies - mine >= best.lies - theirs)) return false;
  }
  [best.lies, best.order, best.cover, best.under, best.part] = [lies, order, cover, under, part];
  return true;
}

/** A skin's ramp swapped for another: a skin texel the forge drew on a step of `from` takes that step of `to`. */
export interface SkinSwap {
  readonly from: readonly Rgb[];
  readonly to: readonly Rgb[];
}

/** `rgb` with its skin swapped, where it is a step of the skin's ramp. */
export function swapped(rgb: Rgb, skin: SkinSwap | null): Rgb {
  if (!skin) return rgb;
  const step = skin.from.findIndex((each) => each[0] === rgb[0] && each[1] === rgb[1] && each[2] === rgb[2]);
  return step < 0 ? rgb : (skin.to[step] ?? rgb);
}

/** An outfit's or a weapon's colour channels, as the forge marks them (strips.py `CHANNELS`): main, second, accent and
 *  light. */
export const CHANNELS = ['main', 'second', 'accent', 'light'] as const;
export type Channel = (typeof CHANNELS)[number];

/** The colour channels' swap: the mark of the first (the index's `tones`, the rest after it in `CHANNELS`' order) and
 *  the palette's ramp each takes, by its place among the ramps (none below 0). */
export interface Dyes {
  readonly mark: number;
  readonly ramps: readonly number[];
}

/** The swap putting each channel `colours` names on that ramp of `palette`, its marks as `tones` gives them; null for
 *  none named, or where the forge marks no channels. A ramp the palette lacks is a mistake. */
export function dyesOf(
  colours: Partial<Readonly<Record<Channel, string>>>,
  tones: Readonly<Record<string, number>>,
  palette: Palette,
): Dyes | null {
  const mark = tones[CHANNELS[0]] ?? 0;
  if (mark <= 0 || CHANNELS.every((channel) => colours[channel] === undefined)) return null;
  const ramps = [...palette.keys()];
  return {
    mark,
    ramps: CHANNELS.map((channel, index) => {
      if (tones[channel] !== mark + index) {
        throw new Error(`the colour channel ${channel} is not marked ${mark + index}`);
      }
      const ramp = colours[channel];
      if (ramp === undefined) return -1;
      if (!palette.has(ramp)) throw new Error(`no ramp ${ramp} in the palette`);
      return ramps.indexOf(ramp);
    }),
  };
}

/** `rgb` marked `mark`, on the ramp `dyes` picks for its colour channel at the step it is on, where it is a step of
 *  `palette`'s; as it is otherwise. */
export function dyed(rgb: Rgb, mark: number, dyes: Dyes | null, palette: Palette): Rgb {
  const ramp = dyes ? (dyes.ramps[mark - dyes.mark] ?? -1) : -1;
  if (!dyes || ramp < 0) return rgb;
  for (const steps of palette.values()) {
    const step = steps.findIndex((each) => each[0] === rgb[0] && each[1] === rgb[1] && each[2] === rgb[2]);
    if (step >= 0) return [...palette.values()][ramp]?.[step] ?? rgb;
  }
  return rgb;
}

/** A layer's strips decoded: its colour and its depth (red and green the depth; blue the part in its low four bits,
 *  the recolour mark in its high four), RGBA, top row first, each `width` by `height`: a row of cells a view, a cell
 *  a frame. */
export interface Strips {
  readonly width: number;
  readonly height: number;
  readonly colour: Uint8Array;
  readonly depth: Uint8Array;
}

/** A layer as it is stacked: its strips, its cell in the move, its weights in depth units, and the mark of the
 *  texels whose skin is swapped (0 for none). */
export interface Stacked {
  readonly strips: Strips;
  readonly cell: Cell;
  readonly order: number;
  readonly cover: number;
  readonly under: number;
  readonly skin: number;
}

/** One stacked picture: RGBA top row first, and each pixel's depth in depth units (FAR where nothing is drawn). */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
  readonly depth: Int32Array;
}

/** Whether a texel marked `mark` on `part` is skin a worn layer hides: `hides` the hidden parts, a bit each (looks.ts
 *  `hiddenParts`), `skin` the mark of the layer's skin texels (0 for none). */
export const hidden = (hides: number, skin: number, mark: number, part: number): boolean =>
  skin > 0 && mark === skin && ((hides >> part) & 1) === 1;

/** The picture `layers` stack into, bottom first, in a box (`box`, its root where each layer's root is laid), seen
 *  in `view` at `frame` (a move shorter in a layer holds its last), each skin texel swapped by `skin`, the skin of
 *  the parts `hides` names (a bit each) left out, and each colour channel's texels on the ramp `dye` picks. */
export function stackPicture(
  layers: readonly Stacked[],
  box: Cell,
  view: number,
  frame: number,
  skin: SkinSwap | null,
  hides = 0,
  dye: { readonly dyes: Dyes; readonly palette: Palette } | null = null,
): Picture {
  const [width, height] = box.cell;
  const pixels = new Uint8Array(width * height * 4);
  const depth = new Int32Array(width * height).fill(FAR);
  const bests = Array.from({ length: width * height }, emptyBest);
  for (const layer of layers) {
    const { strips, cell } = layer;
    const [cellWidth, cellHeight] = cell.cell;
    const [shiftX, shiftY] = [cell.root[0] - box.root[0], cell.root[1] - box.root[1]];
    const column = Math.min(frame, cell.frames - 1) * cellWidth;
    for (let row = 0; row < height; row++) {
      const cellY = row + shiftY;
      if (cellY < 0 || cellY >= cellHeight) continue;
      for (let across = 0; across < width; across++) {
        const cellX = across + shiftX;
        if (cellX < 0 || cellX >= cellWidth) continue;
        const source = ((view * cellHeight + cellY) * strips.width + column + cellX) * 4;
        if (!strips.colour[source + 3]) continue;
        const lies = (strips.depth[source] ?? 0) * 256 + (strips.depth[source + 1] ?? 0);
        const blue = strips.depth[source + 2] ?? 0;
        if (hidden(hides, layer.skin, blue >> 4, blue & 15)) continue;
        const texel = { lies, part: blue & 15, ...layer };
        const spot = row * width + across;
        const best = bests[spot] ?? emptyBest();
        if (!weigh(best, texel, view >= 2)) continue;
        const own: Rgb = [strips.colour[source] ?? 0, strips.colour[source + 1] ?? 0, strips.colour[source + 2] ?? 0];
        const skinned = layer.skin > 0 && blue >> 4 === layer.skin;
        const shown = skinned ? swapped(own, skin) : own;
        pixels.set([...(dye ? dyed(shown, blue >> 4, dye.dyes, dye.palette) : shown), 255], spot * 4);
        depth[spot] = lies;
      }
    }
  }
  return { width, height, pixels, depth };
}
