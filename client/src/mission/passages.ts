// Transverse slices of the four connectors. Increasing progress travels toward decreasing Z.
// The mission collision tests check these points against the matching Rust section table.
export type Stop = { readonly x: number; readonly z: number; readonly r: number; readonly y: number };
export const runs: readonly (readonly Stop[])[] = [
  [
    { x: 0, z: 426, r: 3.4, y: 0 },
    { x: 0, z: 421, r: 1.43, y: 0 },
    { x: 0, z: 413, r: 1.43, y: 0 },
    { x: -9, z: 403, r: 1.72, y: 1.6 },
    { x: -9, z: 397, r: 1.4, y: 1.6 },
    { x: -17, z: 391, r: 1.96, y: 1.6 },
    { x: -17, z: 386, r: 4.15, y: 1.6 },
    { x: -17, z: 379, r: 4.15, y: 1.6 },
    { x: -16, z: 375, r: 1.38, y: 1.6 },
    { x: -8, z: 368, r: 1.82, y: 1.6 },
    { x: -8, z: 361, r: 1.38, y: 0.4 },
    { x: 4, z: 351, r: 2.02, y: 0.4 },
    { x: 4, z: 345, r: 1.32, y: 0.4 },
    { x: 13, z: 338, r: 2.1, y: 1.35 },
    { x: 13, z: 332, r: 3.2, y: 1.35 },
    { x: 13, z: 327, r: 1.55, y: 1.35 },
    { x: 6, z: 319, r: 1.63, y: 0 },
    { x: 6, z: 312, r: 1.34, y: 0 },
    { x: 0, z: 306, r: 1.74, y: 0 },
    { x: 0, z: 302, r: 3.4, y: 0 },
  ],
  [
    { x: 0, z: 284, r: 3.4, y: 0 },
    { x: 0, z: 278, r: 3.4, y: 0 },
    { x: 0, z: 274, r: 1.52, y: 0 },
    { x: 9, z: 266, r: 2, y: 0 },
    { x: 9, z: 260, r: 1.55, y: 0.96 },
    { x: 18, z: 253, r: 2.03, y: 2.08 },
    { x: 18, z: 248, r: 1.56, y: 2.08 },
    { x: 12, z: 243, r: 2.34, y: 2.08 },
    { x: 12, z: 240, r: 4, y: 2.08 },
    { x: 12, z: 235, r: 4, y: 2.08 },
    { x: 11, z: 232, r: 1.58, y: 2.08 },
    { x: 1, z: 224, r: 2.22, y: 1.08 },
    { x: -7, z: 218, r: 2.23, y: 0 },
    { x: -7, z: 214, r: 1.47, y: 0 },
    { x: 0, z: 208, r: 1.86, y: 0 },
    { x: 0, z: 204, r: 3.4, y: 0 },
  ],
  [
    { x: 0, z: 189, r: 3.4, y: 0 },
    { x: 0, z: 184, r: 1.5, y: 0 },
    { x: -7, z: 178, r: 1.93, y: 0.98 },
    { x: -7, z: 169, r: 1.4, y: 2.42 },
    { x: 1, z: 161, r: 1.91, y: 2.42 },
    { x: 1, z: 156, r: 1.36, y: 2.42 },
    { x: 9, z: 149, r: 2.13, y: 2.42 },
    { x: 9, z: 146, r: 3.65, y: 2.42 },
    { x: 9, z: 141, r: 3.65, y: 2.42 },
    { x: 9, z: 137, r: 1.37, y: 2.42 },
    { x: 16, z: 132, r: 2.22, y: 2.42 },
    { x: 16, z: 127, r: 1.33, y: 2.42 },
    { x: 4, z: 116, r: 1.94, y: 0.9 },
    { x: 4, z: 110, r: 1.5, y: 0 },
    { x: -4, z: 103, r: 2.16, y: 0 },
    { x: -11, z: 97, r: 3.42, y: 0 },
    { x: -11, z: 92, r: 3.42, y: 0 },
    { x: -10, z: 89, r: 1.39, y: 0 },
    { x: 0, z: 81, r: 2.1, y: 0 },
    { x: 0, z: 77, r: 3.4, y: 0 },
  ],
  [
    { x: 0, z: 62, r: 3.4, y: 0 },
    { x: 0, z: 58, r: 1.58, y: 0 },
    { x: 9, z: 50, r: 1.95, y: 1.12 },
    { x: 9, z: 44, r: 1.33, y: 1.12 },
    { x: -4, z: 34, r: 2.17, y: 1.12 },
    { x: -4, z: 28, r: 1.37, y: 2.06 },
    { x: -13, z: 20, r: 1.95, y: 3.15 },
    { x: -13, z: 16, r: 1.41, y: 3.15 },
    { x: -15, z: 12, r: 4.56, y: 3.15 },
    { x: -15, z: 6, r: 4.56, y: 3.15 },
    { x: -15, z: 1, r: 1.44, y: 3.15 },
    { x: -6, z: -6, r: 2.13, y: 3.15 },
    { x: -6, z: -10, r: 1.31, y: 3.15 },
    { x: 4, z: -18, r: 2.05, y: 1.94 },
    { x: 4, z: -21, r: 1.34, y: 1.94 },
    { x: 11, z: -27, r: 1.9, y: 0.94 },
    { x: 11, z: -32, r: 1.35, y: 0.14 },
    { x: 0, z: -41, r: 2.09, y: 0 },
    { x: 0, z: -45, r: 1.62, y: 0 },
    { x: 0, z: -48, r: 3.4, y: 0 },
  ],
];
export function section(z: number): Stop | undefined {
  for (const run of runs) {
    if (z > run[0]!.z || z < run[run.length - 1]!.z) continue;
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1]!,
        b = run[i]!;
      if (z < b.z) continue;
      const f = (a.z - z) / (a.z - b.z);
      return { z, x: a.x + f * (b.x - a.x), r: a.r + f * (b.r - a.r), y: a.y + f * (b.y - a.y) };
    }
  }
  return undefined;
}
