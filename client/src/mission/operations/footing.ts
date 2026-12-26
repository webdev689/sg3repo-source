import type { Operation } from './layout.ts';

/** The steepest ground a soldier walks up, as rise over run: the steepest a footpath is laid. */
export const steepest = 0.85;
/** Land is judged in squares this wide, so whoever plans a way and whoever walks it agree. */
export const pace = 2;

const known = new WeakMap<Operation, (x: number, z: number) => boolean>();

/** Whether a point of an operation's land is a mountainside: too steep to stand on, and taller than a bank. Its roads
 * and footpaths can always be walked. Its land never changes, so each square of it is judged once. */
export function footing(op: Operation): (x: number, z: number) => boolean {
  const same = known.get(op);
  if (same) return same;
  // The land's squares: 0 is yet to be judged, 1 can be walked and 2 is steep. Past them, nothing is kept.
  const half = Math.ceil(op.radius / pace) + 2,
    side = 2 * half + 1,
    judged = new Uint8Array(side * side),
    land = (x: number, z: number) => Math.max(0, op.height(x, z));
  const square = (x: number, z: number) => {
    const i = Math.round(x / pace) + half,
      j = Math.round(z / pace) + half;
    return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i;
  };
  for (const line of [...op.trails, ...op.roads.map((road) => road.line)])
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!],
        steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
      for (let k = 0; k <= steps; k++)
        for (const u of [-pace, 0, pace])
          for (const v of [-pace, 0, pace]) {
            const at = square(a.x + ((b.x - a.x) * k) / steps + u, a.z + ((b.z - a.z) * k) / steps + v);
            if (at >= 0) judged[at] = 1;
          }
    }
  const steep = (x: number, z: number) => {
    const at = square(x, z);
    if (at >= 0 && judged[at]) return judged[at] === 2;
    const u = Math.round(x / pace) * pace,
      v = Math.round(z / pace) * pace,
      slope = Math.hypot(land(u + 2, v) - land(u - 2, v), land(u, v + 2) - land(u, v - 2)) / 4;
    let shut = slope > steepest;
    if (shut) {
      const [e, w, s, n] = [land(u + 4, v), land(u - 4, v), land(u, v + 4), land(u, v - 4)];
      shut = Math.max(e, w, s, n) - Math.min(e, w, s, n) > 3;
    }
    if (at >= 0) judged[at] = shut ? 2 : 1;
    return shut;
  };
  known.set(op, steep);
  return steep;
}
