// The mission's cameras (`paint.js`): the films' fixed shots and rails, and the player's eye in play, with its shake,
// its lean after a blade, the recoil and the aim's zoom.
import { surveyTime } from '../field/survey.ts';
import { bladeLean } from '../arms/blade.ts';
import { canSight } from '../arms/firearmMotion.ts';
import { scopeGlass, scopeZoom } from '../arms/firearms.ts';
import type { Lean } from '../arms/bladeAtlas.ts';
import { recoilLens, recoilPixels, shotsFor } from '../arms/kick.ts';
import { horizon } from '../arms/traversal.ts';
import type { Camera } from '../render/g.ts';
import { EYE_FOV } from '../render/geometry.ts';
import { axisCamera } from './axisFilm.ts';
import { departCamera } from './departFilm.ts';
import { rescueCamera } from './rescueCamera.ts';
import { rideCamera, SOFT } from './rideCamera.ts';
import { Raum } from './elsewhere.ts';
import { aboard, vesselCamera } from './vesselFilm.ts';
import { edge, prefs, profile, road, run, stowed } from './frame.ts';
import { grade } from './level.ts';
import { abs, clamp, ease, max, min, mix, pi, sin } from './shared.ts';
import { mountOf } from '../mount.ts';
import { stance } from '../squad.ts';
import { roadY } from '../vehicles/road.ts';
import { Vault } from './vault.ts';

/** The view that a sight's zoom magnifies, radians high. */
const SIGHTED = 0.73;

/** A rail's stop: x, y, z, yaw and pitch. */
export type Stop = readonly [number, number, number, number, number];

/** The descent's rail down to where the player lies. */
export const pathIn: readonly Stop[] = [
  [-9, 3.28, 400, 3.02, -0.16],
  [-6.3, 2.81, 406, 2.42, -0.11],
  [-1.02, 1.82, 411.8, 2.68, -0.1],
  [0.03, 1.58, 417, 3.2, -0.04],
  [-0.4, 1.54, 422, 3.04, -0.08],
  [-0.12, 1.11, 427.14, 3.1, -0.075],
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

/** How far under a standing soldier's eye theirs is on the ground, and on one knee over somebody, metres. */
const lows = { down: 1.15, kneels: 0.6, stands: 0 };
let low = 0,
  lowAt = 0;
/** How far the player's eye is down by now: it gets there, and back up, in half a second. */
function sunk(stable: boolean) {
  const to = lows[stance(run)],
    elapsed = run.t - lowAt;
  lowAt = run.t;
  low = stable || elapsed < 0 || elapsed > 0.5 ? to : low + (to - low) * (1 - Math.exp(-9 * elapsed));
  return low;
}

const LEVEL: Lean = [0, 0, 0, 0];
/** How far the view leans by now, and what that goes after: twice eased, it neither jumps nor starts with a jerk. */
let [leant, after] = [LEVEL, LEVEL],
  leantAt = 0;
/** How the blade's pictures lean the view, as far as the blade is in view. They change in jumps; the view does not. */
function swung() {
  const elapsed = run.t - leantAt,
    share = elapsed < 0 || elapsed > 0.5 ? 1 : 1 - Math.exp(-28 * elapsed);
  leantAt = run.t;
  const nearer = (from: Lean, to: Lean) => from.map((part, i) => mix(part, to[i]!, share)) as unknown as Lean;
  after = nearer(after, bladeLean(run.blade) ?? LEVEL);
  leant = nearer(leant, after);
  const leans = stowed < 1 && leant.some((part) => abs(part) > 1e-3);
  return leans ? leant.map((part) => part * (1 - stowed)) : undefined;
}

/** The view thrown after the blade: rolled, turned and brought nearer as its pictures say, `strength` as far.
 *  The aim is the rules' and stays where it was, and `look` says where the player still looks. */
function leaned(view: Camera & { fov: number }, strength: number): Camera {
  const lean = strength ? swung() : undefined;
  if (!lean) return view;
  const [roll, right, down, nearer] = lean.map((part) => part * strength * SOFT) as unknown as Lean;
  // A drawing is 108 texels high.
  const half = Math.tan(view.fov / 2);
  return {
    ...view,
    roll: (-roll * pi) / 180,
    yaw: view.yaw + Math.atan((right / 54) * half),
    pitch: view.pitch - Math.atan((down / 54) * half),
    look: [view.yaw, view.pitch],
    fov: 2 * Math.atan(half / (1 + nearer)),
  };
}

/** The camera of this frame. */
export function camera(): Camera {
  const { step: s, p, t, age: u, aim, shake, gun } = run;
  const stable = prefs.steady;
  const film = aboard(s, u, !!profile?.intro);
  if (film) return vesselCamera(film.film, film.u, stable);
  if (s === 'depart') return departCamera(run, stable);
  const mount = mountOf(run);
  if (mount) return rideCamera(run, mount, stable, road ? (_x, z) => roadY(road!, z) : grade);
  if (run.pursuit) return axisCamera(run, run.pursuit, stable);
  const rescue = rescueCamera(run, stable);
  if (rescue) return rescue;
  if (s === 'awaken') return Vault.camera(p, u, stable);
  if (s === 'survey') return Raum.survey(surveyTime(u, stable));
  if (s === 'descent') return glide(pathIn, stable ? min(1, Math.floor(u / 2.4) / 5) : u / 12.5);
  if (s === 'wake' || s === 'create' || (s === 'eyes' && u < 0.94)) {
    const v = s === 'wake' ? ease(u / 4.85) : 1,
      // Only legacy missions still need negative space for the editor beside the survivor.
      l = profile?.intro ? 0 : s === 'create' ? 1 : s === 'eyes' ? 1 - ease(u / 0.91) : ease((u - 4.45) / 0.55),
      focus = s === 'eyes' && !stable ? ease(u / 0.94) : 0;
    return {
      x: mix(-0.12, -0.04, v),
      y: mix(1.11, 1.29, v) + 0.22 * focus,
      z: 430 + mix(-2.86, -2.68, v) + 0.81 * focus,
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
      yaw: stable ? 0 : sin(a * 2 * pi) * 0.62,
      pitch: stable ? 0 : sin(a * pi) * 0.256 - 0.03,
      fov: EYE_FOV,
    };
  }
  const strength = stable ? 0 : (prefs.shake ?? 1);
  const bump = strength * shake * (sin(t * 83) * 0.026 + sin(t * 121) * 0.018);
  const travel = horizon(p.motion, stable, aim);
  const base = EYE_FOV + travel.fov - aim * 0.35;
  const sighted = canSight(run.action, !!run.blade);
  const zoom = sighted ? scopeZoom(gun, run.armory) : 1;
  const fov = zoom > 1 ? 2 * Math.atan(mix(Math.tan(base / 2), Math.tan(SIGHTED / 2) / zoom, aim)) : base;
  const glass = sighted && aim > 0.5 ? scopeGlass(gun, run.armory, edge.h, 2 * aim - 1) : undefined;
  const shots = shotsFor(run.fx);
  const state = {
    gun,
    aim,
    ...(run.armory ? { armory: run.armory } : {}),
    steady: stable,
    age: run.act,
    action: run.action,
    ammo: gun ? (run.ammo[gun] ?? 0) : 0,
  };
  const eye = {
    ...p,
    y: p.y - sunk(stable),
    z: ['eyes', 'radio', 'history'].includes(s) ? 430 : p.z,
    pitch: p.pitch + travel.pitch,
    fov,
    ...(glass && { glass }),
  };
  const last = shots.at(-1);
  if (!strength || !gun || last?.kind !== gun || t - last.born > 0.8)
    return leaned({ ...eye, yaw: eye.yaw + bump, pitch: eye.pitch + bump * 0.65 }, strength);
  // The room raises the generic floor on every shot. Keep an independent hit
  // or explosion, without adding a second jolt to each round of a burst.
  const floor = max(0, (gun === 'Gatling' ? 0.073 : 0.05) - 1.28 * (t - last.born));
  const impact = Math.abs(shake - floor) < 1e-6 ? 0 : bump;
  const lens = recoilLens(eye.pitch + impact * 0.65, fov, recoilPixels(state, shots, t, strength));
  return leaned({ ...eye, yaw: eye.yaw + impact + lens.yaw, pitch: lens.pitch }, strength);
}
