// The Meerkat's running gear and joints, in its model's metres, forward and up from its centre on the ground. The
// deriver bakes the mesh against this same belt (`tools/stargrim/derive_meerkat.py`), so this file imports nothing.

/** How many times its model's size the tank is drawn, as the rules have it (`vehicle.rs`). */
export const SCALE = 1.8;

export const gauge = {
  /** From the centre line to the middle of a track, and the width of its shoes. */
  track: 0.86,
  shoe: 0.37,
  belt: 0.05,
  /** Five road wheels a side, by how far forward each stands. */
  stations: [1.04, 0.52, 0, -0.52, -1.04],
  hub: 0.285,
  wheel: 0.235,
  /** Forward, up and radius. */
  sprocket: [1.47, 0.665, 0.215],
  idler: [-1.44, 0.61, 0.195],
  rollers: [
    [-0.5, 0.79, 0.07],
    [0.55, 0.81, 0.07],
  ],
  arm: [0.3, 0.45],
  /** Where the turret turns, the gun tilts and the sight head and the hatch sit: x, y and z. */
  ring: [0, 1.3, 0.22],
  joint: [0, 1.5, -0.36],
  head: [0, 2.13, -0.1],
  hatch: [0, 1.965, 0.685],
} as const;

/** Where each word's stencil is painted on the Panther's sheet, below its last tile: left, top, width and height. */
export const stencils = { MEERKAT: [2, 997, 123, 21], '07': [131, 997, 33, 21] } as const;

/** The belt's closed line round its rollers, sprocket, road wheels and idler, each corner forward and up. */
export function beltPath(): [number, number][] {
  const { stations, hub, wheel, belt, rollers, sprocket, idler } = gauge;
  const rounds = [...rollers, sprocket, ...stations.map((f) => [f, hub, wheel] as const), idler].map(
    ([f, y, r]) => [f, y, r + belt / 2] as const,
  );
  const next = (i: number) => rounds[(i + 1) % rounds.length]!;
  // The way out of each round along the straight run to the one after it.
  const leave = rounds.map(([f, y, r], i) => {
    const [u, v, q] = next(i);
    return Math.atan2(v - y, u - f) + Math.acos((r - q) / Math.hypot(u - f, v - y));
  });
  const points: [number, number][] = [];
  for (const [i, [f, y, r]] of rounds.entries()) {
    const start = leave.at(i - 1)!;
    const out = leave[i]!;
    let wrap = start - out;
    while (wrap < -Math.PI / 2) wrap += 2 * Math.PI;
    while (wrap > Math.PI * 1.5) wrap -= 2 * Math.PI;
    const count = wrap > 1e-9 ? Math.ceil(wrap / 0.2) : 0;
    for (let k = 0; k <= count; k++) {
      const a = start - (count ? (wrap * k) / count : wrap / 2);
      points.push([f + r * Math.cos(a), y + r * Math.sin(a)]);
    }
    // The slack upper run hangs between its supports.
    const [u, v, q] = next(i);
    const [a, b] = points.at(-1)!;
    const [c, d] = [u + q * Math.cos(out), v + q * Math.sin(out)];
    const span = Math.hypot(c - a, d - b);
    if (Math.sin(out) <= 0.8 || span <= 0.3) continue;
    for (let k = 1; k < 6; k++) {
      const t = k / 6;
      points.push([a + (c - a) * t, b + (d - b) * t - 0.085 * span * span * t * (1 - t)]);
    }
  }
  return points;
}
