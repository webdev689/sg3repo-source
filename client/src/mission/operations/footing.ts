import type { Operation } from './layout.ts';

/** The steepest ground a soldier walks up, as rise over run: the steepest a footpath is laid. */
export const steepest = 0.85;
/** Land is judged in squares this wide, so whoever plans a way and whoever walks it agree. */
export const pace = 2;

/** Whether a point of an operation's land is a mountainside: too steep to stand on, and taller than a bank. Its roads
 * and footpaths can always be walked. */
export function footing(op: Operation): (x: number, z: number) => boolean {
  const known = new Map<number, boolean>(),
    key = (x: number, z: number) => Math.round(x / pace) * 4096 + Math.round(z / pace),
    land = (x: number, z: number) => Math.max(0, op.height(x, z));
  for (const line of [...op.trails, ...op.roads.map((road) => road.line)])
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!],
        steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
      for (let k = 0; k <= steps; k++)
        for (const u of [-pace, 0, pace])
          for (const v of [-pace, 0, pace])
            known.set(key(a.x + ((b.x - a.x) * k) / steps + u, a.z + ((b.z - a.z) * k) / steps + v), false);
    }
  return (x, z) => {
    const at = key(x, z);
    let steep = known.get(at);
    if (steep === undefined) {
      const [u, v] = [Math.round(x / pace) * pace, Math.round(z / pace) * pace],
        slope = Math.hypot(land(u + 2, v) - land(u - 2, v), land(u, v + 2) - land(u, v - 2)) / 4;
      steep = slope > steepest;
      if (steep) {
        const round = [land(u + 4, v), land(u - 4, v), land(u, v + 4), land(u, v - 4)];
        steep = Math.max(...round) - Math.min(...round) > 3;
      }
      known.set(at, steep);
    }
    return steep;
  };
}
