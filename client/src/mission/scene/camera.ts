// The mission's cameras (`paint.js`): the films' fixed shots and rails, and the player's eye in play, with its shake,
// the beacon's cast, the frag's wrist and shoulder, the recoil, the evade's kick and the aim's zoom.
import type { Camera } from '../render/g.ts';
import { Raum } from './elsewhere.ts';
import { prefs, run } from './frame.ts';
import { clamp, ease, max, min, mix, pi, sin } from './shared.ts';
import { Vault } from './vault.ts';

/** A rail's stop: x, y, z, yaw and pitch. */
export type Stop = readonly [number, number, number, number, number];

/** The descent's rail down to where the player lies. */
export const pathIn: readonly Stop[] = [
  [0.6, 2.63, -26, 2.84, -0.13],
  [1.12, 1.5, -20, 2.74, -0.02],
  [1.43, 1.42, -15, 3.34, 0.13],
  [-0.8, 1.94, -10, 3.45, -0.05],
  [-1, 1.32, -6, 2.93, -0.07],
  [-0.12, 1.11, -2.86, 3.1, -0.075],
];

/** The camera `f` of the way along the rail `points`. */
export function glide(points: readonly Stop[], f: number): Camera {
  const u = clamp(f) * (points.length - 1),
    j = min(points.length - 2, Math.floor(u)),
    k = u - j;
  const [x, y, z, yaw, pitch] = points[j]!.map((v, i) => {
    const a = points[max(0, j - 1)]![i]!,
      b = points[j + 1]![i]!,
      c = points[min(j + 2, points.length - 1)]![i]!;
    return mix(v, b, ease(k)) + 0.5 * k * (1 - k) * ((b - a) * (1 - k) - (c - v) * k);
  }) as unknown as Stop;
  return { x, y, z, yaw, pitch, fov: 0.88 };
}

/** The camera of this frame. */
export function camera(): Camera {
  const { step: s, p, t, age: u, aim, shake, recoil } = run;
  const stable = prefs.steady;
  if (s === 'awaken') return Vault.camera(p, u, stable);
  if (s === 'survey') return Raum.survey(stable ? [0.9, 5, 11.4, 15][min(3, Math.floor(u / 4.5))]! : u);
  if (s === 'descent') return glide(pathIn, stable ? min(1, Math.floor(u / 2.1) / 5) : u / 11);
  if (s === 'wake' || s === 'create' || (s === 'eyes' && u < 0.94)) {
    const v = s === 'wake' ? ease(u / 4.85) : 1,
      l = s === 'create' ? ease(u / 0.55) : s === 'eyes' ? 1 - ease(u / 0.91) : 0,
      focus = s === 'eyes' && !stable ? ease(u / 0.94) : 0;
    return {
      x: mix(-0.12, -0.04, v),
      y: mix(1.11, 1.29, v) + 0.22 * focus,
      z: mix(-2.86, -2.68, v) + 0.81 * focus,
      yaw: 3.1 + v * 0.023 + l * 0.35,
      pitch: mix(-0.075, -0.115, v),
      fov: 0.88,
    };
  }
  if (s === 'emerge') {
    const a = ease(u / 6);
    return {
      x: 0,
      y: 1.61,
      z: -86.3 - a * 2.7,
      yaw: stable ? 0 : sin(a * 2 * pi) * 0.68,
      pitch: stable ? 0 : sin(a * pi) * 0.21 - 0.04,
      fov: 1.04,
    };
  }
  if (s === 'meeting') return { x: -3.25, y: 1.6, z: -10.2, yaw: 1.54, pitch: -0.008, fov: 0.93 - 0.18 * ease(u / 6) };
  const bump = stable ? 0 : shake * (sin(t * 83) * 0.026 + sin(t * 121) * 0.018);
  // Pitch settles to the unmodified camera before the release transform.
  const beat = (a: number, d: number) => sin(pi * clamp((u - a) / d)) ** 2;
  const cast =
    s === 'inbound' && !stable
      ? -0.012 * beat(0.135, 0.31) - 0.022 * beat(0.435, 0.215) + 0.019 * beat(0.678, 0.245) - 0.007 * beat(0.91, 0.27)
      : 0;
  const motion = (a: number, d: number) => sin(pi * clamp((run.act - a) / d)) ** 2;
  const throwing = run.action === 'frag' && !stable;
  const wrist = throwing ? 0.019 * motion(0.33, 0.282) - 0.021 * motion(0.635, 0.27) : 0;
  const shoulder = throwing
    ? -0.011 * motion(0.115, 0.22) +
      0.027 * motion(0.34, 0.277) -
      0.029 * motion(0.63, 0.285) +
      0.009 * motion(0.91, 0.205)
    : 0;
  return {
    ...p,
    yaw: p.yaw + bump + wrist,
    pitch: p.pitch + cast + shoulder + bump * 0.65 + (stable ? 0 : recoil * 0.004),
    fov: 1.04 - aim * 0.31 + (stable || !run.dash ? 0 : 0.062 * sin(pi * clamp((t - run.evadeAt) / 0.235))),
  };
}
