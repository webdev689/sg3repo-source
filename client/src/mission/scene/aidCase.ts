// A medic carries a compact version of the same field case seen on the supply stands.
import type { G } from '../render/g.ts';

export function aidCase(g: G, x: number, base: number, z: number, scale = 1) {
  const box = (u: number, v: number, w: number, width: number, height: number, depth: number, ink: string) =>
    g.box(x + u * scale, base + v * scale, z + w * scale, width * scale, height * scale, depth * scale, ink);
  for (const [y, w, h, d, col] of [
    [0.19, 0.69, 0.14, 0.47, '#242e36'],
    [0.32, 0.73, 0.18, 0.5, '#3d625c'],
    [0.44, 0.72, 0.058, 0.51, '#182736'],
    [0.514, 0.74, 0.097, 0.52, '#849892'],
  ] as const)
    box(0, y, 0, w, h, d, col);
  for (const a of [-1, 1]) {
    box(a * 0.266, 0.348, 0, 0.05, 0.44, 0.556, '#1b2a30');
    box(a * 0.266, 0.421, 0.282, 0.084, 0.09, 0.015, '#b1ab90');
    box(0, 0.35, a * 0.263, 0.181, 0.055, 0.016, '#d4f9cf');
    box(0, 0.35, a * 0.263, 0.055, 0.181, 0.018, '#d4f9cf');
  }
  box(0, 0.568, 0, 0.24, 0.019, 0.067, '#d3ede1');
  box(0, 0.568, 0, 0.067, 0.018, 0.24, '#d3ede1');
}
