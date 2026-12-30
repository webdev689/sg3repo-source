// Traversal v5 uses its own 20 Hz movement clock. Each direction has the same
// 96×80 pivot, paired wrist contacts and equipment depth as the master rigs.
import { isMovingSkin, type WeaponSkin } from '../../../../shared/armory.ts';
import { coat, coatingsFor } from './fieldMetal.ts';
import type { Gun } from '../run.ts';
import { type FieldCell, tone } from './fieldAtlas.ts';
import type { Ramp } from './look.ts';
import { garment, travelWords, type Dressing } from './outfit.ts';

const motion = ['crouch', 'stand', 'low', 'creep', 'slide', 'jump', 'boost', 'mantle', 'climb'] as const;
const combat = ['aim', 'release', 'ads', 'fire', 'reload', 'aimWalk', 'aimWalkFire', 'walkRaise', 'walkLower'] as const;
const transfers = ['stow', 'draw', 'lowStow', 'lowDraw'] as const;
export type TravelAction = (typeof motion)[number] | (typeof combat)[number] | (typeof transfers)[number];
type Weapon = Gun | null;

export interface TravelAtlas {
  frames(gun: Weapon, action: TravelAction): number;
  socket(gun: Weapon, action: TravelAction, dir: number, index: number): readonly [number, number];
  cell(
    gun: Weapon,
    action: TravelAction,
    dir: number,
    index: number,
    head: Uint32Array,
    skin: Ramp,
    visibleHead?: Uint8Array,
    dress?: Dressing,
    finish?: WeaponSkin,
    phase?: number,
  ): FieldCell;
}

type Track = readonly [start: number, length: number];
interface Chunk {
  clips: Partial<Record<TravelAction, Track>>;
  frames: Uint32Array;
  runs: Uint16Array;
  palette: Uint32Array;
  joints: Int16Array;
}

const kept = ['Free', 'Crimson', 'Dorset', 'Jovian', 'Saturnian', 'Gatling'] as const;
const slung: readonly string[] = ['Crimson', 'Jovian', 'Gatling', 'Flamethrower', 'Lobber'];

function open(data: ArrayBuffer, keys: readonly (Gun | 'Free')[]) {
  const view = new DataView(data);
  const decoder = new TextDecoder();
  const chunks = {} as Record<Gun | 'Free', Chunk>;
  let offset = 0;
  for (const gun of keys) {
    const header = view.getUint32(offset, true);
    const info = JSON.parse(decoder.decode(new Uint8Array(data, offset + 4, header - 4))) as {
      gun: string;
      clips: Chunk['clips'];
      count: number;
      runs: number;
      colours: number;
      joints: number;
    };
    offset += header;
    let count = 0;
    for (const action of gun === 'Free' ? motion : [...motion, ...combat, ...(slung.includes(gun) ? transfers : [])]) {
      const clip = info.clips[action];
      if (!clip || clip[0] !== count || !Number.isInteger(clip[1]) || clip[1] < 1)
        throw Error('Missing traversal clip');
      count += 8 * clip[1];
    }
    if (info.gun !== gun || count !== info.count || !info.colours || info.joints !== travelWords)
      throw Error('Invalid traversal rig');
    const frames = new Uint32Array(data, offset, count);
    offset += frames.byteLength;
    const runs = new Uint16Array(data, offset, info.runs);
    offset += runs.byteLength;
    const palette = new Uint32Array(data, offset, info.colours * 2);
    offset += palette.byteLength;
    const joints = new Int16Array(data, offset, count * travelWords);
    offset += joints.byteLength;
    chunks[gun] = { clips: info.clips, frames, runs, palette, joints };
  }
  if (offset !== data.byteLength) throw Error('Unexpected traversal atlas size');
  return chunks;
}

/** `ends` is how many ends of the gun each exposure begins with: the muzzle, and for some the near end too. */
export function travelAtlas(data: ArrayBuffer, keys: readonly (Gun | 'Free')[] = kept, ends = 1): TravelAtlas {
  const chunks = open(data, keys);
  function frame(chunk: Chunk, action: TravelAction, dir: number, index: number) {
    const clip = chunk.clips[action];
    if (
      !clip ||
      !Number.isInteger(dir) ||
      dir < 0 ||
      dir >= 8 ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= clip[1]
    )
      throw RangeError('Invalid traversal frame');
    return clip[0] + dir * clip[1] + index;
  }
  const socket = (value: number) => [value & 255, value >> 8] as const;
  return {
    frames(gun, action) {
      return chunks[gun ?? 'Free'].clips[action]?.[1] ?? 0;
    },
    socket(gun, action, dir, index) {
      const chunk = chunks[gun ?? 'Free'];
      return socket(chunk.runs[chunk.frames[frame(chunk, action, dir, index)]!]!);
    },
    cell(gun, action, dir, index, head, skin, visibleHead, dress, finish, phase = 0) {
      const moving = isMovingSkin(finish) ? finish : undefined;
      const paint = finish && gun ? coatingsFor(gun, action === 'boost')?.get(moving ? undefined : finish) : undefined;
      const plate: number[] | undefined = moving && paint ? [] : undefined;
      visibleHead?.fill(0);
      const chunk = chunks[gun ?? 'Free'];
      const { runs, palette, joints } = chunk;
      const id = frame(chunk, action, dir, index);
      let at = chunk.frames[id]!;
      const muzzle = socket(runs[at]!);
      const breech = ends === 2 ? socket(runs[at + 1]!) : undefined;
      at += ends;
      const pixels =
        dress?.(joints.subarray(id * travelWords, (id + 1) * travelWords), dir, false) ?? new Uint32Array(96 * 80);
      const tones = skin.map(tone);
      while (runs[at]) {
        let dst = runs[at++]! - 1;
        const end = dst + runs[at++]!;
        while (dst < end) {
          const pos = runs[at++]! * 2;
          const tag = palette[pos + 1]!;
          const uv = tag & 65535;
          const shade = (tag >>> 16) & 7;
          if (uv && head[uv] && visibleHead) visibleHead[dst] = 1;
          if (uv && head[uv]) pixels[dst] = head[uv]!;
          else if (!(dress && tag & garment) && palette[pos]) {
            const pixel = palette[pos];
            const metal = !tag ? paint?.get(pixel) : undefined;
            pixels[dst] = metal ?? ((shade && tones[shade - 1]) || pixel);
            if (plate && metal !== undefined) plate.push(dst, metal);
          }
          dst++;
        }
      }
      return coat(breech ? { pixels, muzzle, breech } : { pixels, muzzle }, moving, plate, phase);
    },
  };
}
