// The data-only combat bake has one independently indexed chunk per native gun.
// Facing, gait and action time remain separate axes, including during recoil.
import type { Gun } from '../run.ts';
import type { Ramp } from './look.ts';

const actions = [
  'Ready',
  'Hip',
  'ADS',
  'Raise',
  'HipRaise',
  'HipToAim',
  'Fire',
  'AimFire',
  'Sprint',
  'Reload',
  'HipLower',
] as const;
export type FieldAction = (typeof actions)[number];

export interface FieldClip {
  readonly ms: readonly number[];
  readonly fires: readonly number[];
  readonly moving: boolean;
}

export interface FieldCell {
  pixels: Uint32Array;
  muzzle: readonly [number, number];
}

export interface FieldAtlas {
  clip(gun: Gun, action: FieldAction): FieldClip;
  socket(gun: Gun, action: FieldAction, dir: number, step: number, index: number): readonly [number, number];
  /** Planted step -1 or stride 0..11. Sprint runs on its own 16-frame clock. */
  cell(
    gun: Gun,
    action: FieldAction,
    dir: number,
    step: number,
    index: number,
    head: Uint32Array,
    skin: Ramp,
    visibleHead?: Uint8Array,
  ): FieldCell;
}

interface Directory {
  gun: Gun;
  clips: Record<FieldAction, FieldClip & { start: number }>;
  count: number;
  rows: number;
  colours: number;
}

interface Chunk {
  clips: Directory['clips'];
  frames: Uint32Array;
  rows: Uint16Array;
  palette: Uint32Array;
}

const guns: readonly Gun[] = ['Crimson', 'Dorset', 'Jovian', 'Saturnian', 'Gatling'];

function open(data: ArrayBuffer) {
  const view = new DataView(data);
  const decoder = new TextDecoder();
  const chunks = {} as Record<Gun, Chunk>;
  let offset = 0;
  for (const gun of guns) {
    const header = view.getUint32(offset, true);
    const directory = JSON.parse(decoder.decode(new Uint8Array(data, offset + 4, header - 4))) as Directory;
    offset += header;
    const { clips, count, colours } = directory;
    let total = 0;
    for (const action of actions) {
      const { ms, start, moving } = clips[action];
      if (!ms.length || start !== total) throw Error('Incomplete combat clip');
      total += 8 * (moving ? 13 : 1) * ms.length;
    }
    if (gun !== directory.gun || count !== total || !colours) throw Error('Invalid combat rig');
    const frames = new Uint32Array(data, offset, count * 81);
    offset += frames.byteLength;
    const rows = new Uint16Array(data, offset, directory.rows);
    offset += rows.byteLength;
    const palette = new Uint32Array(data, offset, colours * 3);
    offset += palette.byteLength;
    chunks[gun] = { clips, frames, rows, palette };
  }
  if (offset !== data.byteLength) throw Error('Unexpected combat atlas size');
  return chunks;
}

// The renderer places smoke and hot gas over the exposed skin and hair. Preserve
// its straight-alpha blend after replacing that texel with the selected look.
function over(pixel: number, fx: number) {
  const k = (fx >>> 24) / 255;
  let colour = 0xff000000;
  for (let shift = 0; shift <= 16; shift += 8)
    colour |= Math.round(((fx >> shift) & 255) * k + ((pixel >> shift) & 255) * (1 - k)) << shift;
  return colour;
}

function tone(hex: string) {
  const rgb = parseInt(hex.slice(1), 16);
  return 0xff000000 | ((rgb & 255) << 16) | (rgb & 65280) | (rgb >> 16);
}

/** Read a decompressed field.bin without fetching assets or creating canvases. */
export function fieldAtlas(data: ArrayBuffer): FieldAtlas {
  const chunks = open(data);
  function frame(gun: Gun, action: FieldAction, dir: number, step: number, index: number) {
    const { start, moving, ms } = chunks[gun].clips[action];
    if (
      !Number.isInteger(dir) ||
      dir < 0 ||
      dir >= 8 ||
      !Number.isInteger(step) ||
      step < -1 ||
      step >= 12 ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= ms.length
    )
      throw RangeError('Invalid combat frame');
    const pose = moving ? dir * 13 + step + 1 : dir;
    return (start + pose * ms.length + index) * 81;
  }
  function socket(gun: Gun, at: number) {
    const tip = chunks[gun].frames[at]!;
    return [tip & 255, tip >> 8] as const;
  }
  return {
    clip(gun, action) {
      return chunks[gun].clips[action];
    },
    socket(gun, action, dir, step, index) {
      return socket(gun, frame(gun, action, dir, step, index));
    },
    cell(gun, action, dir, step, index, head, skin, visibleHead) {
      visibleHead?.fill(0);
      const { frames, rows, palette } = chunks[gun];
      let at = frame(gun, action, dir, step, index);
      const muzzle = socket(gun, at++);
      const pixels = new Uint32Array(96 * 80);
      const tones = skin.map(tone);
      for (let y = 0; y < 80; ++y) {
        let row = frames[at++]!;
        if (!row) continue;
        const run = rows[row++]!;
        let dst = y * 96 + (run & 255);
        const end = dst + (run >> 8);
        while (dst < end) {
          const pos = rows[row++]! * 3;
          const marker = palette[pos + 1]!;
          // A bare temple can expose the forearm under a raised weapon.
          const shade = marker > 7 ? marker >>> 16 : marker;
          const face = marker > 7 && head[marker & 65535];
          if (face && visibleHead) visibleHead[dst] = 1;
          const custom = face || (shade && tones[shade - 1]);
          const fx = palette[pos + 2]!;
          pixels[dst++] = custom ? (fx ? over(custom, fx) : custom) : palette[pos]!;
        }
      }
      return { pixels, muzzle };
    },
  };
}
