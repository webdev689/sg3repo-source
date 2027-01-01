// The rescue rig records the points on each soldier's clothing and head that
// reached the eye. Read those points on the same garments and faces as standing.
import type { Sigil } from '../../../../shared/union/types.ts';
import { garmentOf, type Garment } from './attire.ts';
import { defaults } from './look.ts';
import { colour, palette } from './militia.ts';
import { nativeHead, type Rig, type Uniform } from './native.ts';
import { unionCoat } from './unionCoat.ts';

export function rescueFit(data: ArrayBuffer) {
  const header = 139 * 4;
  if (data.byteLength < header) throw Error('Incomplete rescue poses');
  const first = new Uint32Array(data, 0, 139);
  const bytes = new Uint8Array(data, header);
  const count = first[138]!;
  if (first[0] || count * 6 !== bytes.length) throw Error('Incomplete rescue poses');
  // Deinterleave the compressed file once. Each cell then takes two reads
  // per sample, without decoding the transparent area around either soldier.
  const map = new Uint32Array(139 + 2 * count);
  for (let cell = 0; cell < 138; cell++) {
    const start = first[cell]!,
      end = first[cell + 1]!;
    if (start >= end || end > count) throw Error('Invalid rescue pose');
    let at = 0,
      index = 139 + start * 2;
    map[cell] = index;
    for (let i = start; i < end; ++i) {
      at = (at + bytes[i]! + (bytes[count + i]! << 8)) & 65535;
      if (at >= (cell < 136 ? 96 * 80 : 288 * 213)) throw Error('Rescue sample outside its cell');
      map[index++] = at | (bytes[count * 2 + i]! << 16);
      map[index++] = bytes[count * 3 + i]! | (bytes[count * 4 + i]! << 8) | (bytes[count * 5 + i]! << 16);
    }
  }
  map[138] = map.length;
  return map;
}

/** One soldier, keeping each facing only while their complete field look matches. */
export function fieldWear(rig: Rig, kit: Uniform, mark?: Sigil) {
  const heads: Uint32Array[] = [];
  const head = (dir: number) => (heads[dir] ??= nativeHead(rig, kit, dir));
  const garment = mark ? unionCoat(mark) : (garmentOf(kit.outfit) ?? garmentOf(defaults.outfit)!);
  const skin = rig.skin[kit.tone]!.map(([r, g, b]) => (0xff000000 | r | (g << 8) | (b << 16)) >>> 0);
  const boots = garment.boots ?? palette(rig.ramps.rubber.join(' ').replaceAll('#', ''));
  return { head, garment, skin, boots };
}
type Wear = {
  head(dir: number): Uint32Array;
  garment: Garment;
  skin: readonly number[];
  boots: readonly number[];
};

function surface({ garment, skin, boots }: Wear, label: number, sample: number) {
  const part = label & 15;
  const x = sample & 255,
    y = (sample >>> 8) & 255;
  const light = sample >>> 16;
  const front = !(label & 64);
  const side = label & 32 ? -1 : 1;
  const u = (x - 8) / 8;
  // Torso coordinates are native pixels. The joint coordinates run 0..12
  // along a limb, 0..16 across it. Carry through the original contact shadows.
  switch (part) {
    case 1:
      return colour(garment.suit, light / 20);
    case 2:
      return garment.jacket(x - 48, y, front, light / 18, 0);
    case 4:
    case 5:
      if (y >= 64) return colour(boots, light / 19);
      return garment.trousers(side, y, u, side * u, front ? 1 : -1, part === 5, light / 17);
    case 6:
    case 7:
      return garment.sleeve(part === 7 ? -1 : 1, Math.round((y * 2) / 3), u, light / 18, skin);
    case 8:
    case 9:
      return garment.forearm(part === 9 ? -1 : 1, Math.round((y * 5) / 6), u, light / 30, skin);
    default:
      return colour(skin, light / 13);
  }
}

/** One pass in the baked depth order. A transparent head sample leaves the
 * nearer shoulder, second soldier or sky in place. */
export function dressRescue(map: Uint32Array, cell: number, dst: Uint32Array, by: Wear, patient: Wear) {
  for (let i = map[cell]!, end = map[cell + 1]!; i < end; i += 2) {
    const mark = map[i]!,
      sample = map[i + 1]!;
    const at = mark & 65535,
      label = mark >>> 16;
    if (label) dst[at] = surface(label & 16 ? patient : by, label, sample);
    else {
      const soldier = sample & 32768 ? patient : by;
      const head = soldier.head((sample >>> 12) & 7);
      const pixel = head[sample & 4095];
      if (pixel) dst[at] = pixel;
    }
  }
}
