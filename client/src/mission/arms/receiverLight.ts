// An exposure is painted once when the weapon is equipped. Coordinates use
// the rig's fine camera, even for a cropped reload or a rotating sidearm.
import { tracks } from './reflectionTracks.ts';
import { ridges } from './receiverRidges.ts';
import { reloadCamera } from './reloadCamera.ts';
export type Catch = { x: number; y: number; dx: number; dy: number; radius: number; name?: string; pose?: number };
export function shoulder(name: string, x: number, y: number, load: boolean, tick: number): Catch | undefined {
  const m = tracks[name];
  if (!m) return;
  const a = load ? m.load : tick >= 0 && m.fire.length ? m.fire : m.at;
  const i = a === m.at ? 0 : tick * 4;
  if (i + 3 >= a.length || i < 0) return;
  const dx = a[i + 2]! - a[i]!,
    dy = a[i + 3]! - a[i + 1]!;
  const length = Math.hypot(dx, dy);
  if (length < 4) return;
  const span = Math.hypot(m.at[2]! - m.at[0]!, m.at[3]! - m.at[1]!);
  const radius = m.width * Math.max(0.55, Math.min(1.3, length / span));
  return { x: a[i]! - 2 * x, y: a[i + 1]! - 2 * y, dx, dy, radius, name, pose: load ? tick : -1 };
}
// Concentric stepped bands follow the projected segment and the depth cuts.
export function reflection(keys: Uint8Array, w: number, mark: Catch) {
  const { x, y, dx, dy, radius } = mark;
  const out = new Uint8Array(keys.length);
  const span = Math.hypot(dx, dy);
  const l = Math.max(0, Math.floor(Math.min(x, x + dx) - radius));
  const r = Math.min(w, Math.floor(Math.max(x, x + dx) + radius) + 1);
  const b = Math.min(keys.length / w, Math.floor(Math.max(y, y + dy) + radius) + 1);
  for (let v = Math.max(0, Math.floor(Math.min(y, y + dy) - radius)); v < b; v++)
    for (let u = l; u < r; u++) {
      const i = v * w + u;
      const key = keys[i]!;
      if (!key || key >= 24 || (key & 7) < 2) continue;
      const along = ((u - x) * dx + (v - y) * dy) / (span * span);
      if (along < 0 || along > 1) continue;
      // Run a single bright core down the machined shoulder. Let a tool cut
      // interrupt it, but don't turn small variations in the normal into gaps.
      const across = ((v - y) * dx - (u - x) * dy) / span;

      // The face catches the sky, the narrow rolled lip catches the sun. Avoid
      // a blurred luminous line through the middle of an otherwise flat plate.
      const tip = Math.min(along, 1 - along);
      const width = radius * (0.7 + 0.42 * along);
      const a = across / width;
      const wide = radius >= 6;
      if (a < (wide ? -0.89 : -0.68) || a > (wide ? 0.83 : 0.56)) continue;
      let band = wide
        ? a < -0.62
          ? 2
          : a < -0.16
            ? 3
            : a < 0.19
              ? 5
              : a < 0.55
                ? 4
                : 2
        : a < -0.51
          ? 1
          : a < -0.18
            ? 2
            : a < 0.24
              ? 4
              : 3;
      if (!wide && a >= 0 && a < 0.25 && along > 0.34 && along < 0.72) band = 5;
      if (tip < 0.08 || (!wide && along < 0.32)) band = Math.max(1, band - 1);
      if ((key & 7) === 2) band = Math.min(band, 2);
      out[i] = band;
    }
  if (mark.name) accents(out, keys, w, mark, mark.name);
  return out;
}

// Project the drawn edge with its own depth. For a recoiling sidearm the
// animation is a 2D wrist rotation pinned at the shoulder's two original ends.
function accents(out: Uint8Array, keys: Uint8Array, w: number, m: Catch, name: string) {
  const path = tracks[name]!;
  const [x, y, u, v] = path.at as [number, number, number, number];
  const norm = (u - x) ** 2 + (v - y) ** 2;
  const c = (m.dx * (u - x) + m.dy * (v - y)) / norm;
  const s = (m.dy * (u - x) - m.dx * (v - y)) / norm;
  const camera = reloadCamera(name, m.pose ?? -1);
  const project = (a: number, b: number, d: number) => {
    if (camera) {
      const point = camera(a, b, d / 1000);
      const i = m.pose! * 4;
      return [point[0] + m.x - path.load[i]!, point[1] + m.y - path.load[i + 1]!] as const;
    }
    return [m.x + c * (a - x) - s * (b - y), m.y + s * (a - x) + c * (b - y)] as const;
  };
  const h = out.length / w;
  for (const [a, b, z, e, f, t, size, colour] of ridges[name] ?? []) {
    const [x0, y0] = project(a, b, z),
      [x1, y1] = project(e, f, t);
    const dx = x1 - x0,
      dy = y1 - y0,
      span = Math.hypot(dx, dy);
    if (span < 3.5 || span > Math.hypot(e - a, f - b) * 2.5) continue;
    const rad = 0.5 * size;
    const l = Math.max(0, Math.floor(Math.min(x0, x1) - rad));
    const right = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + rad));
    const bot = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + rad));
    for (let j = Math.max(0, Math.floor(Math.min(y0, y1) - rad)); j <= bot; j++)
      for (let i = l; i <= right; i++) {
        const k = i + j * w,
          key = keys[k]!;
        if (!key || key >= 24 || (key & 7) < 2) continue;
        const u = ((i - x0) * dx + (j - y0) * dy) / (span * span);
        if (u < 0 || u > 1) continue;
        const v = ((j - y0) * dx - (i - x0) * dy) / span;
        if (Math.abs(v) > rad) continue;
        // Offset the return one step from the lit lip.
        const fade = Number(u > 0.68 || v > 0.52);
        out[k] = Math.max(colour >= 6 ? 6 : 1, colour - fade);
      }
  }
  // A clipped edge must resolve to a stroke, never a lone hot texel. Check
  // both diagonals, since some receivers turn a full 45 degrees in the hand.
  for (let j = 0; j < out.length; j++) {
    if (!out[j]) continue;
    const x = j % w;
    const neighbours =
      Number(!!out[j - w]) +
      Number(!!out[j + w]) +
      (x ? Number(!!out[j - 1]) + Number(!!out[j - 1 - w]) + Number(!!out[j - 1 + w]) : 0) +
      (x + 1 < w ? Number(!!out[j + 1]) + Number(!!out[j + 1 - w]) + Number(!!out[j + 1 + w]) : 0);
    if (!neighbours) out[j] = 0;
  }
}
