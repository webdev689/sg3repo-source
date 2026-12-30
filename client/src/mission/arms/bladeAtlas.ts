// The Honorblade's two indexed drawings: the blade in the hand, which the gun kit drew, and the soldier who carries it,
// from the Armory R5 export with its spark and its hit and miss timing. Both follow one clock and the same combo joins.
import type { BladeState, Foundry } from '../../platform/armory.ts';
import { meleeStats } from '../../../../shared/crew/meleeStats.ts';
import { accents } from '../../platform/meleeArt.ts';
import { guardLight } from './bladeLight.ts';

/** The bionic hand's sixteen shades, after nothing. */
export const steelRamp = [0, 16, 23, 30, 37, 47, 56, 66, 79, 93, 106, 124, 141, 159, 178, 198, 217].map((value) =>
  value === 0 ? 0 : 0xff000000 + value * 0x010101,
);

type Clip = BladeState['action'] | 'walk';
type RGB = [number, number, number];
type Clock = { length: number; hit: number[]; miss: number[]; impact: number; contact: [number, number][] };
/** How far the view rolls, in degrees, then goes right, down and nearer, in the drawing's texels and as a share. */
export type Lean = readonly [number, number, number, number];
type Join = ['linkIn' | 'linkOut', number, number, number];
interface Directory {
  first: {
    /** The drawings of each clip, in turn. Of two, the second is the one shown when the cut runs on from the last
     *  (before its blow) or into the next (after it). */
    clips: Record<Exclude<Clip, 'idle' | 'walk'>, (number | [number, number])[]>;
    /** The blade at rest, then lowered by thirds. */
    guard: number[];
    /** The way back from a cut the next never followed. */
    settle: Partial<Record<Clip, number[]>>;
    /** How the view leans with each drawing (`Lean`). */
    lean: Lean[];
    /** The colours of a drawing's inks past the hand's, for each foundry. */
    inks: Record<Foundry, string>;
    /** The six skins' colours. */
    tones: string[];
  };
  third: {
    rows: Record<Clip, [number, number]>;
    joins: Partial<Record<Clip, Join[]>>;
    walkIndex: number[];
    offsets: [number, number, number][];
    mounts: [number, number, string[]][];
    hipIndex: number[];
    hipPaint: Record<string, string>;
  };
  timing: Partial<Record<Clip, Clock>>;
  /** How far idling and walking move the blade, in thirds of its texels. */
  carry: Record<'idle' | 'walk', [number, number][]>;
  starts: number[];
  hitStart: number;
  soldierStart: number;
  cells: number;
}

export { accents };
const foundries: Record<Foundry, number> = { Crimson: 0, Jovian: 1, Saturnian: 2, Dorset: 3 };
const colour = (hex: string): RGB => [
  parseInt(hex.slice(0, 2), 16),
  parseInt(hex.slice(2, 4), 16),
  parseInt(hex.slice(4), 16),
];
const pack = (red: number, green: number, blue: number, alpha = 255) =>
  (red | (green << 8) | (blue << 16) | (alpha << 24)) >>> 0;
const ink = (hex: string) => pack(...colour(hex.slice(1)));

/** The inks `rrggbbaa` words name, as pixels. */
const inksOf = (words: string) =>
  words.split(' ').map((word) => {
    const n = parseInt(word.padEnd(8, 'f'), 16);
    return pack(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  });

/** The colours of the blade in the hand: the sixteen shades of the hand, then the metal, the light and its trail. */
function bladeRamp({ tones, inks }: Directory['first'], hand: number, foundry: Foundry, steady: boolean) {
  const ramp = new Uint32Array(256);
  ramp.set(hand === 6 ? steelRamp.slice(1) : inksOf(tones[hand]!), 1);
  ramp.set(inksOf(inks[foundry]), 17);
  // What the air shows is a light's trail, which stays off for reduced motion.
  if (steady) for (const [i, shade] of ramp.entries()) if (shade >>> 24 < 255) ramp[i] = 0;
  return ramp;
}

/** The spark of a hit, in the foundry's light. */
function sparkRamp(foundry: Foundry) {
  const rgb = colour(accents[foundry].slice(1));
  const ramp = new Uint32Array(256);
  for (const [i, value] of [0, 0.12, 0.24, 0.4, 0.53, 0.68, 0.83, 0.96].entries()) {
    const [r, g, b] = rgb.map((power) => Math.round(power + (255 - power) * value)) as RGB;
    for (const [j, alpha] of [9, 14, 20, 27, 36, 47, 60, 75, 91, 109, 129, 150, 173, 197, 221, 245].entries())
      ramp[128 + i * 16 + j] = pack(r, g, b, alpha);
  }
  return ramp;
}

function soldierRamp(
  view: DataView,
  hand: number,
  skin: number,
  foundry: Foundry,
  steady: boolean,
  rifle: Uint32Array | null,
) {
  const [red, green, blue] = colour(accents[foundry].slice(1));
  const uniform = foundries[foundry];
  const inks: Record<string, number> = {
    e: pack(red, green, blue),
    f: pack(99 + 0.61 * red, 99 + 0.61 * green, 99 + 0.61 * blue),
    d: pack(red, green, blue, 41),
    m: pack(red, green, blue, 70),
    t: pack(red, green, blue, 115),
    u: pack(red, green, blue, 191),
    v: pack(166 + 0.349 * red, 166 + 0.349 * green, 166 + 0.349 * blue, 226),
    l: pack(116, 129, 156, 156),
    p: pack(41, 49, 64, 181),
    o: pack(129, 146, 163, 74),
  };
  if (steady) for (const code of 'dmtuvlpo') inks[code] = 0;
  const ramp = new Uint32Array(view.getUint16(0, true));
  // Keep ownership beside the resolved paint. An empty rifle texel reveals
  // its actual backing material and a glow never changes that material.
  const material = new Uint8Array(ramp.length);
  const paint = new Uint8Array(ramp.length);
  let pos = 2;
  for (let i = 0; i < ramp.length; i++) {
    const tag = view.getUint8(pos++);
    if (i <= 30) paint[i] = i;
    // The two pauldrons share suit and outline tags with the body and blade.
    // Keep their original indexed panel and dark seam distinct under a coat.
    material[i] = (i >= 1 && i <= 4) || i === 14 || i === 15 ? 7 : i === 5 || i === 6 ? 8 : tag;
    if (tag === 0) {
      ramp[i] = view.getUint32(pos, true);
      pos += 4;
    } else if (tag === 1) {
      ramp[i] = inks[String.fromCharCode(view.getUint8(pos++))]!;
    } else if (tag === 2) {
      const slot = view.getUint16(pos, true);
      const under = view.getUint16(pos + 2, true);
      ramp[i] = rifle?.[slot] || ramp[under]!;
      if (!rifle?.[slot]) {
        material[i] = material[under]!;
        paint[i] = paint[under]!;
      }
      pos += 4;
    } else if (tag === 6) {
      const under = view.getUint16(pos, true);
      const base = ramp[under]!;
      material[i] = material[under]!;
      paint[i] = paint[under]!;
      const amount = view.getUint8(pos + 2) * 0.15;
      const glow = (channel: number, shift: number) => {
        const value = (base >>> shift) & 255;
        return value + channel * amount * (1 - value / 255);
      };
      ramp[i] = steady || !base ? base : pack(glow(red, 0), glow(green, 8), glow(blue, 16), base >>> 24);
      pos += 3;
    } else {
      const choose = tag === 3 ? uniform * 6 + skin : tag === 4 ? hand : uniform;
      ramp[i] = view.getUint32(pos + choose * 4, true);
      pos += 4 * (tag === 3 ? 24 : tag === 4 ? 7 : 4);
    }
  }
  return Object.assign(ramp, { material, paint });
}

// The third-person sheet stores tight rows in direction-major order. Build the
// index once rather than searching through the rig or redrawing the soldier.
function soldierIndex(view: DataView, count: number) {
  let pos = 2;
  const sizes = [4, 1, 4, 96, 28, 16, 3];
  for (let i = 0; i < view.getUint16(0, true); i++) pos += 1 + sizes[view.getUint8(pos)]!;
  const icon = new Uint32Array(128 * 56);
  for (let i = 0; i < icon.length; i++, pos += 4) icon[i] = view.getUint32(pos, true);
  const rows = new Uint32Array(80 * count);
  for (let dir = 0; dir < 8; dir++)
    for (let y = 0; y < 80; y++)
      for (let id = dir; id < count; id += 8) {
        rows[id * 80 + y] = pos;
        if (view.getUint8(pos++)) pos += 1 + view.getUint8(pos) * 2;
      }
  if (pos !== view.byteLength) throw Error('Incomplete Honorblade soldier sheet');
  return { icon, rows };
}

// Attacks move on a 15 fps clock, the owner wanting them choppier: each pose a swing or its settle reaches holds for
// 66 ms. The view eases from one to the next (`scene/camera.ts`). The room's timing is untouched.
const HOLD = 66;
/** How long each drawing of the blade being drawn or put away shows, in milliseconds. */
const DRAWN = 40;
export function held(state: BladeState, length: number | undefined): BladeState {
  let shown = state;
  if (length) shown = { ...shown, p: (Math.floor((shown.p * length) / HOLD) * HOLD) / length };
  if (shown.settleMs !== undefined) shown = { ...shown, settleMs: Math.floor(shown.settleMs / HOLD) * HOLD };
  return shown;
}

// Keep a 66 ms hold in real time even when the blade has a different swing duration. Map the
// first held frame after the room's contact to the original impact cel. Simply rescaling the
// entire clip can skip that drawing on a fast cut or show it before the hit on a heavy one.
function contactAt(ms: number) {
  return Math.ceil((ms * 0.46) / HOLD) * HOLD;
}

function stepped(move: BladeState, clock?: Clock) {
  const { action, melee } = move;
  if (!clock || !melee || melee === 'honorblade' || action === 'idle') return held(move, clock?.length);
  const duration = meleeStats[melee][action][0];
  const at = Math.floor((duration * move.p + 1e-7) / HOLD) * HOLD;
  const impact = contactAt(duration);
  const contact = Math.ceil(clock.impact / HOLD) * HOLD;
  const shown =
    at <= impact ? (at * contact) / impact : contact + ((at - impact) * (clock.length - contact)) / (duration - impact);
  return { ...move, p: shown / clock.length };
}

export function bladeAtlas(buffer: ArrayBuffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const table = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Directory;
  const data = new DataView(buffer, 4 + length, table.soldierStart);
  const side = new DataView(buffer, data.byteOffset + table.soldierStart);
  const { rows, icon } = soldierIndex(side, table.cells);
  const { first, third } = table;
  // The camera and the soldier can load only the pose table and the soldier sheet.
  // A guard key can still describe a lean when there are no first-person pixels.
  const frontBytes = table.hitStart ?? table.soldierStart;
  const guards = frontBytes
    ? guardLight(new DataView(buffer, data.byteOffset, frontBytes), table.starts, first.guard ?? [], first.lean.length)
    : undefined;
  const hilt = Object.fromEntries(Object.entries(third.hipPaint).map(([code, hex]) => [code, ink(hex)]));

  /** The drawing of the blade in the hand in a clip that is not at rest, or nothing as a lunge sets out. */
  function drawing({ action, p, settleMs, linkIn, linkOut }: BladeState, clip: Clip) {
    if (clip !== action) return first.settle[clip]![Math.floor(settleMs! / HOLD)];
    if (clip === 'idle') return;
    const clock = table.timing[clip];
    const line = first.clips[clip];
    const ms = p * (clock?.length ?? line.length * DRAWN) + 0.001;
    const at = Math.min(line.length - 1, Math.floor(ms / (clock ? HOLD : DRAWN)));
    const cel = line[at]!;
    if (typeof cel !== 'number') return cel[+(ms < clock!.impact ? linkIn : linkOut)];
    return clip === 'sprint' && !at ? undefined : cel;
  }

  function sample(state: BladeState, walking: boolean, seconds: number) {
    const { action, p, settle, settleMs } = state;
    let clip: Clip = action;
    let phase = p;
    if (settle && settleMs !== undefined && settleMs < 125) {
      clip = settle;
      phase = (11 + (5 * settleMs) / 125) / 16;
    } else if (action === 'idle') {
      clip = walking ? 'walk' : 'idle';
      const period = walking ? 960 : 1800;
      phase = ((((seconds * 1000) % period) + period) % period) / period;
    }
    const clock = table.timing[clip];
    const [start, count] = third.rows[clip];
    let index = Math.max(0, Math.min(count - 1, Math.floor(phase * count)));
    if (clock && clip === action) {
      const starts = state.connected ? clock.hit : clock.miss;
      index = starts.length - 1;
      while (index > 0 && phase * clock.length + 0.00001 < starts[index]!) index--;
    }
    let row = start + index;
    for (const [flag, from, to, base] of third.joins[clip] ?? []) {
      if (state[flag] && index >= from && index < to) {
        row = base + index - from;
        break;
      }
    }
    // The same ready pose can end a cut. Only idle and walk inherit its bob.
    const carry = clip === 'idle' || clip === 'walk' ? table.carry[clip][index] : undefined;
    // The soldier keeps its own walk cycle while the blade is lowered, and a lunge sets out from there.
    const lower = state.lower ?? 0;
    const low = first.guard[Math.min(3, Math.floor((lower + 2) / 4))]!;
    const key = carry ? low : (drawing(state, clip) ?? low);
    return { clip, index, key, row, carry, lean: first.lean[key]! };
  }

  function front(dst: Uint32Array, key: number, hand: number, ramp: Uint32Array) {
    const index = key + (hand === 6 ? first.lean.length : 0);
    const source = guards?.get(index) ?? data;
    let offset = source === data ? table.starts[index]! : 0;
    dst.fill(0);
    for (let y = 0; y < 108; y++) {
      const start = y * 192 + source.getUint16(offset, true);
      const end = start + source.getUint16(offset + 2, true);
      offset += 4;
      for (let i = start; i < end; i++) dst[i] = ramp[source.getUint8(offset++)]!;
    }
  }

  function soldier(
    dst: Uint32Array,
    row: number,
    dir: number,
    ramp: ReturnType<typeof soldierRamp>,
    tags?: Uint8Array,
    source?: Uint8Array,
  ) {
    const id = 8 * row + (dir & 7);
    dst.fill(0);
    tags?.fill(0);
    source?.fill(0);
    for (let y = 0; y < 80; y++) {
      let offset = rows[id * 80 + y]!;
      const left = side.getUint8(offset++);
      if (!left) continue;
      const start = y * 96 + left - 1;
      const end = start + side.getUint8(offset++);
      for (let i = start; i < end; i++, offset += 2) {
        const paint = side.getUint16(offset, true);
        dst[i] = ramp[paint]!;
        if (tags) tags[i] = ramp.material[paint]!;
        if (source) source[i] = ramp.paint[paint]!;
      }
    }
  }

  function impact(dst: Uint32Array, index: number, foundry: Foundry) {
    const ramp = sparkRamp(foundry);
    const base = table.hitStart + 14400 * index;
    for (let i = 0; i < 14400; i++) dst[i] = ramp[data.getUint8(base + i)]!;
  }

  // The room can confirm a hit while the previous drawing is still held.
  // Start the spark once both the hit and its contact drawing have arrived.
  function impactAge({ action, p, impactMs, melee }: BladeState) {
    const clock = table.timing[action];
    if (impactMs === undefined || !clock || action === 'idle') return;
    if (melee && melee !== 'honorblade') {
      const duration = meleeStats[melee][action][0];
      return Math.min(impactMs, p * duration - contactAt(duration));
    }
    const contact = Math.ceil(clock.impact / HOLD) * HOLD;
    return Math.min(impactMs, p * clock.length - contact);
  }

  return {
    sample,
    front,
    soldier,
    impact,
    impactAge,
    handRamp: (hand: number, foundry: Foundry, steady: boolean) => bladeRamp(first, hand, foundry, steady),
    bodyRamp: (hand: number, skin: number, foundry: Foundry, steady: boolean, gun: Uint32Array | null = icon) =>
      soldierRamp(side, hand, hand === 6 ? skin : hand, foundry, steady, gun),
    mount: third,
    /** The paint of each letter of the hilt at the hip, whose edge is lit as the foundry's. */
    hiltRamp: (foundry: Foundry): Record<string, number> => ({ ...hilt, e: ink(accents[foundry]) }),
    contact: (clip: Clip, dir: number) => table.timing[clip]?.contact[dir],
    stepped: (state: BladeState) => stepped(state, table.timing[state.action]),
  };
}
