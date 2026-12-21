// The Honorblade's two indexed drawings share an exposure clock and combo joins.
// Pixel data and hit and miss timing come directly from the Armory R5 export.
import type { BladeState, Foundry } from '../../platform/armory.ts';

type Clip = BladeState['action'] | 'walk';
type RGB = [number, number, number];
type Clock = { length: number; hit: number[]; miss: number[]; contact: [number, number][] };
type Join = ['linkIn' | 'linkOut', number, number, number];
interface Directory {
  first: {
    rows: Record<Clip, number[]>;
    joins: Record<string, number[]>;
    count: number;
    grey: string[];
    hands: RGB[][];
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
  starts: number[];
  hitStart: number;
  soldierStart: number;
  cells: number;
}

export const accents = { Crimson: '#ff554a', Jovian: '#54b4ff', Saturnian: '#5ee7a3', Dorset: '#bd94ff' } as const;
const foundries: Record<Foundry, number> = { Crimson: 0, Jovian: 1, Saturnian: 2, Dorset: 3 };
const colour = (hex: string): RGB => [
  parseInt(hex.slice(0, 2), 16),
  parseInt(hex.slice(2, 4), 16),
  parseInt(hex.slice(4), 16),
];
const pack = (red: number, green: number, blue: number, alpha = 255) =>
  (red | (green << 8) | (blue << 16) | (alpha << 24)) >>> 0;

function bladeRamp(source: Directory['first'], hand: number, foundry: Foundry, steady: boolean) {
  const rgb = colour(accents[foundry].slice(1));
  const light = (value: number, power: number) =>
    Math.round(value > 0 ? power + (255 - power) * value : power * (1 + value));
  const mix = (value: number, alpha = 255) =>
    pack(light(value, rgb[0]), light(value, rgb[1]), light(value, rgb[2]), alpha);
  const reflect = (base: RGB, amount: number) => {
    const shine = (i: number) => Math.round(base[i]! + ((255 - base[i]!) * amount * rgb[i]!) / 255);
    return pack(shine(0), shine(1), shine(2));
  };
  const ramp = new Uint32Array(256);
  for (const [i, hex] of source.grey.entries()) {
    const tone = colour(hex);
    ramp[1 + i] = pack(...tone);
    ramp[64 + i] = reflect(tone, 0.16);
    ramp[98 + i] = reflect(tone, 0.38);
  }
  for (const [i, value] of [-0.85, -0.69, -0.48, -0.32, -0.17, 0, 0.18, 0.31, 0.48, 0.65, 0.8, 0.94].entries())
    ramp[i + 32] = mix(value);
  const skin = source.hands[hand];
  if (skin) {
    for (const [i, shade] of skin.entries()) {
      ramp[48 + i] = pack(...shade);
      ramp[82 + i] = reflect(shade, 0.15);
    }
    for (let i = 0; i < 12; i++) ramp[116 + i] = reflect(skin[Math.round((i * 15) / 11)]!, 0.31);
  }
  if (!steady)
    for (const [i, value] of [0, 0.12, 0.24, 0.4, 0.53, 0.68, 0.83, 0.96].entries())
      for (const [j, alpha] of [9, 14, 20, 27, 36, 47, 60, 75, 91, 109, 129, 150, 173, 197, 221, 245].entries())
        ramp[128 + i * 16 + j] = mix(value, alpha);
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
  let pos = 2;
  for (let i = 0; i < ramp.length; i++) {
    const tag = view.getUint8(pos++);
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
      if (!rifle?.[slot]) material[i] = material[under]!;
      pos += 4;
    } else if (tag === 6) {
      const under = view.getUint16(pos, true);
      const base = ramp[under]!;
      material[i] = material[under]!;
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
  return Object.assign(ramp, { material });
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
// 66 ms, for the hands and the eased view alike. The room's timing is untouched.
const HOLD = 66;
export function held(state: BladeState, length: number | undefined): BladeState {
  let shown = state;
  if (length) shown = { ...shown, p: (Math.floor((shown.p * length) / HOLD) * HOLD) / length };
  if (shown.settleMs !== undefined) shown = { ...shown, settleMs: Math.floor(shown.settleMs / HOLD) * HOLD };
  return shown;
}

export function bladeAtlas(buffer: ArrayBuffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const table = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Directory;
  const data = new DataView(buffer, 4 + length);
  const side = new DataView(buffer, data.byteOffset + table.soldierStart);
  const { rows, icon } = soldierIndex(side, table.cells);
  const { first, third } = table;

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
    const line = first.rows[clip];
    const clock = table.timing[clip];
    let index = Math.max(0, Math.min(line.length - 1, Math.floor(phase * line.length)));
    if (clock && clip === action) {
      const starts = state.connected ? clock.hit : clock.miss;
      index = starts.length - 1;
      while (index > 0 && phase * clock.length + 0.00001 < starts[index]!) index--;
    }
    const slot = clip.at(-1)!;
    const key =
      (state.linkIn ? first.joins['in' + slot]?.[index] : undefined) ??
      (state.linkOut ? first.joins['out' + slot]?.[index - 11] : undefined) ??
      line[index]!;
    let row = third.rows[clip][0] + index;
    for (const [flag, from, to, base] of third.joins[clip] ?? []) {
      if (state[flag] && index >= from && index < to) {
        row = base + index - from;
        break;
      }
    }
    return { clip, index, key, row };
  }

  function front(dst: Uint32Array, key: number, hand: number, ramp: Uint32Array) {
    let offset = table.starts[key + (hand === 6 ? 0 : first.count)]!;
    dst.fill(0);
    for (let y = 0; y < 324; y++) {
      const start = y * 576 + data.getUint16(offset, true);
      const end = start + data.getUint16(offset + 2, true);
      offset += 4;
      for (let i = start; i < end; i++) dst[i] = ramp[data.getUint8(offset++)]!;
    }
  }

  function soldier(
    dst: Uint32Array,
    row: number,
    dir: number,
    ramp: ReturnType<typeof soldierRamp>,
    tags?: Uint8Array,
  ) {
    const id = 8 * row + (dir & 7);
    dst.fill(0);
    tags?.fill(0);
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
      }
    }
  }

  function impact(dst: Uint32Array, index: number, ramp: Uint32Array) {
    const base = table.hitStart + 14400 * index;
    for (let i = 0; i < 14400; i++) dst[i] = ramp[data.getUint8(base + i)]!;
  }

  return {
    sample,
    front,
    soldier,
    impact,
    handRamp: (hand: number, foundry: Foundry, steady: boolean) => bladeRamp(first, hand, foundry, steady),
    bodyRamp: (hand: number, skin: number, foundry: Foundry, steady: boolean, gun: Uint32Array | null = icon) =>
      soldierRamp(side, hand, hand === 6 ? skin : hand, foundry, steady, gun),
    mount: third,
    contact: (clip: Clip, dir: number) => table.timing[clip]?.contact[dir],
    stepped: (state: BladeState) => held(state, table.timing[state.action]?.length),
  };
}
