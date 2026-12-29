// Short bevels on the guard, in the gun kit's four authored guard poses. Each
// stroke picks an existing steel ink, so the same cut takes each foundry's finish.
type Stroke = readonly [ink: number, x: number, y: number, toX: number, toY: number];
const guards: readonly (readonly Stroke[])[] = [
  [
    [34, 133, 70, 135, 76],
    [34, 132, 71, 134, 76],
    [42, 133, 71, 134, 74],
    [56, 135, 69, 136, 71],
    [37, 137, 73, 138, 75],
    [35, 132, 78, 138, 77],
    [39, 134, 79, 138, 78],
    [40, 128, 82, 137, 80],
    [31, 132, 81, 136, 80],
    [37, 137, 80, 140, 80],
    [56, 142, 79, 145, 79],
    [34, 137, 81, 143, 81],
    [35, 139, 82, 144, 82],
    [39, 136, 83, 142, 83],
  ],
  [
    [34, 129, 72, 132, 77],
    [34, 130, 72, 133, 77],
    [42, 129, 72, 131, 75],
    [31, 130, 71, 134, 75],
    [37, 131, 72, 132, 73],
    [35, 129, 82, 137, 78],
    [39, 131, 82, 136, 80],
    [40, 125, 87, 137, 81],
    [31, 129, 85, 134, 82],
    [37, 134, 82, 138, 80],
    [56, 141, 79, 143, 78],
    [34, 134, 83, 140, 80],
    [35, 135, 84, 141, 81],
    [39, 133, 86, 137, 84],
  ],
  [
    [36, 124, 78, 128, 82],
    [34, 124, 77, 128, 81],
    [42, 125, 77, 128, 80],
    [31, 126, 76, 131, 80],
    [37, 127, 77, 129, 78],
    [35, 126, 87, 131, 83],
    [39, 128, 86, 132, 83],
    [40, 123, 93, 136, 82],
    [31, 126, 90, 131, 85],
    [37, 131, 85, 134, 83],
    [56, 138, 80, 140, 79],
    [34, 132, 86, 137, 81],
    [35, 132, 87, 138, 82],
    [39, 129, 90, 133, 87],
  ],
  [
    [36, 120, 84, 126, 87],
    [34, 121, 84, 126, 86],
    [42, 122, 84, 125, 85],
    [56, 122, 83, 124, 83],
    [37, 126, 84, 129, 85],
    [35, 124, 92, 127, 87],
    [39, 125, 93, 128, 88],
    [40, 123, 100, 134, 83],
    [31, 125, 96, 129, 90],
    [37, 128, 91, 131, 86],
    [56, 133, 83, 135, 81],
    [34, 130, 91, 133, 86],
    [35, 130, 93, 134, 86],
    [39, 129, 95, 131, 92],
  ],
];

/** Copy only the eight tightly packed guard drawings at load. In the pinned
 *  first-person sheet the guard steel occupies 31–42, with 33 the outline.
 *  Leave the hands, grip, blade, lit edge, trails and cut poses in their original inks. */
export function guardLight(data: DataView, starts: readonly number[], poses: readonly number[], count: number) {
  const cels = new Map<number, DataView>();
  for (const [pose, key] of poses.entries()) {
    const strokes = guards[pose];
    if (!strokes) continue;
    for (const index of [key, key + count]) {
      const start = starts[index]!;
      const rows: number[] = [];
      let at = 0;
      for (let y = 0; y < 108; y++) {
        rows.push(at);
        at += 4 + data.getUint16(start + at + 2, true);
      }
      const base = data.byteOffset + start;
      const copy = new DataView(data.buffer.slice(base, base + at));
      for (const [ink, x, y, toX, toY] of strokes) {
        const steps = Math.max(Math.abs(toX - x), Math.abs(toY - y));
        for (let j = 0; j <= steps; j++) {
          const row = rows[Math.round(y + ((toY - y) * j) / steps)]!;
          const dx = Math.round(x + ((toX - x) * j) / steps) - copy.getUint16(row, true);
          if (dx < 0 || dx >= copy.getUint16(row + 2, true)) continue;
          const here = row + 4 + dx;
          const metal = copy.getUint8(here);
          if (metal >= 31 && metal <= 42 && metal !== 33 && metal !== 41) copy.setUint8(here, ink);
        }
      }
      cels.set(index, copy);
    }
  }
  return cels;
}
