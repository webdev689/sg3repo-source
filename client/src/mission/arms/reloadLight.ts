// The native pose and fitting tiles have no depth pass. Their lossless RGB values still identify
// the original material and light step. Decode only steel, plate and polymer (0, 1, 4).
// The pack's other colours, including charge strips, copper, vent lights and trim, pass through.
import type { WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';

import { materials } from '../../platform/weaponEnamel.ts';

type Tone = { row: number; material: number; level: number; flat: number; lip: number; shade: number };
const tables = new Map<WeaponSkin | undefined, Map<number, Tone>>();

// Canvas stores red in the low byte. Each step has headroom for these small
// offsets without channel overflow. Use the same bounced light as finishLight.
const shift = (red: number, green: number, blue: number) => red + green * 256 + blue * 65536;
const cool = shift(-3, -1, 5);
const sky = shift(0, 4, 6);
const warm = shift(9, 6, 0);
const reflected = [0, cool, cool, 0, sky, sky, warm, warm];

export function metalTones(finish?: WeaponSkin): ReadonlyMap<number, Tone> {
  const known = tables.get(finish);
  if (known) return known;
  const table = new Map<number, Tone>();
  const coat = (rgb: number) => (finish ? skinned(rgb, finish) : rgb) >>> 0;
  for (const [index, row] of materials.entries()) {
    const native = row.split(' ').map((hex) => {
      const n = parseInt(hex, 16);
      return 0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16);
    });
    const lit = native.map((c, i) => coat(c + reflected[i]!));
    native.forEach((c, level) => {
      table.set(c >>> 0, {
        row: index,
        material: index % 3,
        level,
        flat: lit[level]!,
        lip: lit[level + 1] ?? lit[level]!,
        shade: lit[Math.max(1, level - 1)]!,
      });
    });
  }
  tables.set(finish, table);
  return table;
}

/** Resolve the moving lips at half-texel pitch. Walk back so the neighbours toward
 * the key light still hold the original material, even where a magazine turns. */
export function lightReload(data: Uint8ClampedArray, width: number, finish?: WeaponSkin) {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const ramp = metalTones(finish);
  const otherColours = new Map<number, number>();
  for (let i = pixels.length - 1; i >= 0; i--) {
    const c = pixels[i]!;
    if (!c) continue;
    const tone = ramp.get(c);
    if (!tone) {
      // Match the native sheet's tint for lights, decals and translucent vent steam.
      if (finish) {
        let ink = otherColours.get(c);
        if (ink === undefined) {
          ink = skinned(c, finish);
          otherColours.set(c, ink);
        }
        pixels[i] = ink;
      }
      continue;
    }
    let lit = tone.flat;
    if (tone.level > 1 && tone.level < 7) {
      const left = i % width ? pixels[i - 1] : undefined;
      const top = pixels[i - width];
      // Follow a run across the upper or left edge. Leave single pixels and thin pins alone.
      const other = left === c ? top : top === c ? left : undefined;
      if (other && other !== c) {
        const neighbour = ramp.get(other);
        if (neighbour && neighbour.level >= tone.level + 2) lit = tone.shade;
        else if (neighbour && neighbour.level <= tone.level - 2 && tone.level >= 3) lit = tone.lip;
      }
    }
    pixels[i] = lit;
  }
}
