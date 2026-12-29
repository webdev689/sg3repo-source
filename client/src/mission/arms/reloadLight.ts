// The native pose and fitting tiles have no depth pass. Their lossless RGB values still identify
// the original material and light step. Decode only steel, plate and polymer (0, 1, 4).
// The pack's other colours, including charge strips, copper, vent lights and trim, pass through.
import { materials } from '../../platform/weaponEnamel.ts';

type Tone = { row: number; material: number; level: number; flat: number; lip: number; shade: number };
const table = new Map<number, Tone>();

// Canvas stores red in the low byte. Each step has headroom for these small
// offsets without channel overflow. Use the same bounced light as finishLight.
const shift = (red: number, green: number, blue: number) => red + green * 256 + blue * 65536;
const cool = shift(-3, -1, 5);
const sky = shift(0, 4, 6);
const warm = shift(9, 6, 0);
const reflected = [0, cool, cool, 0, sky, sky, warm, warm];

for (const [index, row] of materials.entries()) {
  const native = row.split(' ').map((hex) => {
    const n = parseInt(hex, 16);
    return 0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16);
  });
  const lit = native.map((c, i) => (c + reflected[i]!) >>> 0);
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

export const metalTones = (): ReadonlyMap<number, Tone> => table;
