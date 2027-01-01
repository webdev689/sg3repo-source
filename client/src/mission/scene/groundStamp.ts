// A picture laid flat on the ground: on the wreck's deck, over its ramps, or on the open land with its craters.
import type { Picture, Point } from '../render/g.ts';
import { deckLevel } from '../wreck/incline.ts';
import { cutsInto } from './fragments.ts';
import { g, profile, run } from './frame.ts';
import { groundAt, relief, rising } from './level.ts';
import { settle } from './settledStains.ts';
import { cos, hypot, max, sin } from './shared.ts';

/** `c` laid flat at height `y`, `w` by `d`, turned by `a`. One on the open ground that moves and changes no more has a
 *  name, `settled`, that no other mark of the frame has. */
export function groundStamp(
  c: Picture,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  a = 0,
  soil = false,
  settled?: unknown,
  beneath?: number,
) {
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
    const pits = soil ? run.craters.filter((pit) => cutsInto(pit, x - radius, z - radius, x + radius, z + radius)) : [];
    const soilY = (u: number, v: number) =>
      beneath === undefined ? groundAt(u, v, pits) : relief(u, v, beneath, pits);
    /** The corners along one line of its cuts, which the parts on both sides of it share. */
    const line = (v: number) =>
      Array.from({ length: parts + 1 }, (_, i): Point => {
        const dx = w * (i / parts - 0.5),
          dz = d * (v - 0.5);
        const sx = x + dx * cos(a) - dz * sin(a),
          sz = z + dx * sin(a) + dz * cos(a);
        return [sx, y + (soil ? soilY(sx, sz) : deckLevel(run.ramps, sx, sz)), sz];
      });
    const cut = () => {
      let above = line(0);
      for (let j = 0; j < parts; j++) {
        const [t, b] = [j / parts, (j + 1) / parts];
        const below = line(b);
        for (let i = 0; i < parts; i++)
          g.tile(c, above[i]!, above[i + 1]!, below[i + 1]!, below[i]!, [i / parts, t, (i + 1) / parts, b]);
        above = below;
      }
    };
    if (!soil || settled === undefined) return cut();
    const dug = pits.flatMap((pit) => [pit.x, pit.z, pit.radius, pit.depth, pit.lip, pit.tx, pit.tz]);
    return settle(settled, [c, x, y, z, w, d, a, beneath, ...dug], cut);
  }
  const p = (u: number, v: number) =>
    [x + w * u * cos(a) - d * v * sin(a), y, z + w * u * sin(a) + d * v * cos(a)] as const;
  g.tile(c, p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5));
}
