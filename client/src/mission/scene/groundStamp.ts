// Shared by the Lattice growth and field effects, without loading the rest of the world's atlases.
import type { Picture, Point } from '../render/g.ts';
import { deckLevel } from '../wreck/incline.ts';
import { g, profile, run } from './frame.ts';
import { groundAt, rising } from './level.ts';
import { cos, hypot, max, sin } from './shared.ts';

/** `c` laid flat at height `y`, `w` by `d`, turned by `a`. */
export function groundStamp(c: Picture, x: number, y: number, z: number, w: number, d: number, a = 0, soil = false) {
  // Only subdivide decals that overlap uneven ground. Their height is deck-relative.
  const radius = hypot(w, d) * 0.5;
  const uneven = soil
    ? rising(x, z, radius)
    : (!profile.drill && deckLevel(run.ramps, x, z) > 0) ||
      run.ramps?.some(
        (face) => x + radius >= face.x0 && x - radius <= face.x1 && z + radius >= face.z0 && z - radius <= face.z1,
      );
  if (uneven) {
    const parts = Math.min(18, Math.max(1, Math.ceil(max(w, d) * 3)));
    const sample = (u: number, v: number): Point => {
      const dx = w * (u - 0.5),
        dz = d * (v - 0.5);
      const sx = x + dx * cos(a) - dz * sin(a),
        sz = z + dx * sin(a) + dz * cos(a);
      return [sx, y + (soil ? groundAt(sx, sz) : deckLevel(run.ramps, sx, sz)), sz];
    };
    for (let j = 0; j < parts; j++)
      for (let i = 0; i < parts; i++) {
        const l = i / parts,
          r = (i + 1) / parts,
          t = j / parts,
          b = (j + 1) / parts;
        g.tile(c, sample(l, t), sample(r, t), sample(r, b), sample(l, b), [l, t, r, b]);
      }
    return;
  }
  const p = (u: number, v: number) =>
    [x + w * u * cos(a) - d * v * sin(a), y, z + w * u * sin(a) + d * v * cos(a)] as const;
  g.tile(c, p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5));
}
