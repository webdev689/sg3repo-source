// The data-only combat bake has one independently indexed chunk per native gun.
// Facing, gait and action time remain separate axes, including during recoil.
import { FOUNDRY_MODELS, type WeaponSkin } from '../../../../shared/armory.ts';
import { metalColour, metalKeys } from '../../platform/weaponEnamel.ts';
import type { Gun } from '../run.ts';
import type { Ramp } from './look.ts';
import { combatWords, garment, type Dressing } from './outfit.ts';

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
  /** R5 transfer clips sample a set of native gait tracks alongside each exposure. */
  readonly strides?: number;
  readonly phases?: readonly number[];
}

export interface FieldCell {
  pixels: Uint32Array;
  muzzle: readonly [number, number];
  breech?: readonly [number, number];
}

export interface FieldAtlas<Key extends string = Gun, Action extends string = FieldAction> {
  clip(gun: Key, action: Action): FieldClip;
  socket(gun: Key, action: Action, dir: number, step: number, index: number): readonly [number, number];
  /** Planted step -1 or stride 0..11. Sprint runs on its own 16-frame clock. */
  cell(
    gun: Key,
    action: Action,
    dir: number,
    step: number,
    index: number,
    head: Uint32Array,
    skin: Ramp,
    visibleHead?: Uint8Array,
    dress?: Dressing,
    finish?: WeaponSkin,
  ): FieldCell;
}

interface Directory<Key extends string, Action extends string> {
  gun: Key;
  clips: Record<Action, FieldClip & { start: number }>;
  count: number;
  rows: number;
  colours: number;
  joints: number;
}

interface Chunk<Action extends string> {
  clips: Directory<string, Action>['clips'];
  frames: Uint32Array;
  rows: Uint16Array;
  palette: Uint32Array;
  coatings: Coatings | undefined;
  joints: Int16Array;
}

const guns: readonly Gun[] = ['Crimson', 'Dorset', 'Jovian', 'Saturnian', 'Gatling'];

function open<Key extends string, Action extends string>(
  data: ArrayBuffer,
  keys: readonly Key[],
  expected: readonly Action[],
) {
  const view = new DataView(data);
  const decoder = new TextDecoder();
  const chunks = {} as Record<Key, Chunk<Action>>;
  let offset = 0;
  for (const gun of keys) {
    const header = view.getUint32(offset, true);
    const directory = JSON.parse(decoder.decode(new Uint8Array(data, offset + 4, header - 4))) as Directory<
      Key,
      Action
    >;
    offset += header;
    const { clips, count, colours } = directory;
    let total = 0;
    for (const action of expected) {
      const { ms, start, moving, strides = moving ? 12 : 0, phases } = clips[action];
      if (
        !ms.length ||
        start !== total ||
        (phases && (phases.length !== ms.length || (moving ? ![2, 3, 12].includes(strides) : !!strides)))
      )
        throw Error('Incomplete combat clip');
      total += 8 * (strides + 1) * ms.length;
    }
    if (gun !== directory.gun || count !== total || !colours || directory.joints !== combatWords)
      throw Error('Invalid combat rig');
    const frames = new Uint32Array(data, offset, count * 81);
    offset += frames.byteLength;
    const rows = new Uint16Array(data, offset, directory.rows);
    offset += rows.byteLength;
    const palette = new Uint32Array(data, offset, colours * 3);
    offset += palette.byteLength;
    const joints = new Int16Array(data, offset, count * combatWords);
    offset += joints.byteLength;
    chunks[gun] = { clips, frames, rows, palette, joints, coatings: finishes.get(gun.split('/')[0]!) };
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

/** A `#rrggbb` colour as the opaque pixel it is drawn as, red in the lowest byte. */
export function tone(hex: string) {
  const rgb = parseInt(hex.slice(1), 16);
  return 0xff000000 | ((rgb & 255) << 16) | (rgb & 65280) | (rgb >> 16);
}

// Untagged actor texels include the gun, glass, flash, boots and shadows.
// Only the fitted model's three metal ramps are eligible. Other foundries'
// swatches can coincide with those shadows. The staged bank has native
// colours, while regenerated solids already carry the display palette.
type Coatings = Map<WeaponSkin | undefined, Map<number, number>>;
const finishes = new Map<string, Coatings>();
for (const [maker, foundry] of (['Dorset', 'Crimson', 'Jovian', 'Saturnian'] as const).entries()) {
  const keys = [0, 1, 2].flatMap((k) => metalKeys(maker * 3 + k));
  const coatings: Coatings = new Map();
  for (const finish of [undefined, 'dusk', 'glacier', 'solar'] as const) {
    const colours = new Map<number, number>();
    for (const key of keys) {
      const colour = metalColour(key, finish);
      colours.set(key, colour);
      colours.set(metalColour(key), colour);
    }
    coatings.set(finish, colours);
  }
  for (const model of FOUNDRY_MODELS[foundry]) finishes.set(model, coatings);
}

/** Read a decompressed field.bin without fetching assets or creating canvases. */
export function fieldAtlas(data: ArrayBuffer): FieldAtlas {
  return combatBank(data, guns, actions);
}

/** Both HipFire and Armory R5 store native palette rows with head UVs and a per-frame barrel socket. */
export function combatBank<Key extends string, Action extends string>(
  data: ArrayBuffer,
  keys: readonly Key[],
  expected: readonly Action[],
): FieldAtlas<Key, Action> {
  const chunks = open(data, keys, expected);
  function frame(gun: Key, action: Action, dir: number, step: number, index: number) {
    const { start, moving, ms, strides = moving ? 12 : 0, phases } = chunks[gun].clips[action];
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
    // Pick the nearest native gait track. Never split an actor across cels:
    // hands, barrel, light, face and socket must move as a unit.
    const offset = (step + 12 - (phases?.[index] ?? 0)) % 12;
    const track = step < 0 || !strides ? 0 : 1 + (Math.round((offset * strides) / 12) % strides);
    const pose = dir * (strides + 1) + track;
    return (start + pose * ms.length + index) * 81;
  }
  function socket(gun: Key, at: number) {
    const tip = chunks[gun].frames[at]!;
    return [tip & 255, (tip >>> 8) & 255] as const;
  }
  return {
    clip(gun, action) {
      return chunks[gun].clips[action];
    },
    socket(gun, action, dir, step, index) {
      return socket(gun, frame(gun, action, dir, step, index));
    },
    cell(gun, action, dir, step, index, head, skin, visibleHead, dress, finish) {
      visibleHead?.fill(0);
      const { frames, rows, palette, joints, coatings } = chunks[gun];
      const paint = coatings?.get(finish);
      let at = frame(gun, action, dir, step, index);
      const pose = (at / 81) * combatWords;
      // The heavy bank keeps the other end of the barrel in the high word of this same exposure.
      const rear = frames[at]! >>> 16;
      const muzzle = socket(gun, at++);
      const pixels =
        dress?.(joints.subarray(pose, pose + combatWords), dir, action === 'Sprint') ?? new Uint32Array(96 * 80);
      const tones = skin.map(tone);
      for (let y = 0; y < 80; ++y) {
        let row = frames[at++]!;
        if (!row) continue;
        const run = rows[row++]!;
        let dst = y * 96 + (run & 255);
        const end = dst + (run >> 8);
        while (dst < end) {
          const pos = rows[row++]! * 3;
          const tag = palette[pos + 1]!;
          const marker = tag & (garment - 1);
          // A bare temple can expose the forearm under a raised weapon.
          const shade = marker > 7 ? marker >>> 16 : marker;
          const face = marker > 7 && head[marker & 65535];
          if (face && visibleHead) visibleHead[dst] = 1;
          // Keep the exact depth-visible hands, firearm and effects. Clear
          // the old soldier's outline wherever the recruit's cut is narrower.
          const cloth = dress && tag & garment;
          const custom = face || (cloth ? pixels[dst] : shade && tones[shade - 1]);
          const fx = palette[pos + 2]!;
          if (custom) pixels[dst] = fx ? over(custom, fx) : custom;
          else if (cloth) pixels[dst] = fx;
          else if (palette[pos]) {
            const pixel = palette[pos];
            pixels[dst] = paint && !tag && !fx ? (paint.get(pixel) ?? pixel) : pixel;
          }
          dst++;
        }
      }
      if (rear) return { pixels, muzzle, breech: [rear & 255, rear >> 8] as const };
      return { pixels, muzzle };
    },
  };
}
