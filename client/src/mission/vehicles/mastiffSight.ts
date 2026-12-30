import { sm, type V } from '../field/kit.ts';
import { compose, move, tilt, turn, type Axes } from '../field/pantherRig.ts';
import { along, dot, mul, norm, sub } from '../ordnance/kit.ts';
import type { Camera, G, Model, Point } from '../render/g.ts';
import { basis, WIDE } from '../render/geometry.ts';

/** One recoil stroke for the world rig and the pilot's view of it. */
export function stroke(gun: Axes, joint: Point, kick: number, slide: number, bore: number) {
  const cradle = move(gun, [0, 0, kick], joint);
  const barrelAt = move(gun, [0, 0, slide], cradle);
  return { gun, cradle, barrelAt, muzzle: move(gun, [0, 0, -bore], barrelAt) };
}

// Keep the brace in front of the advancing knee. Scale both distances and part
// dimensions about the eye so depth separation does not change the projected pose.
export const CANOPY_SCALE = 0.054;

interface Load {
  sway: number;
  sink: number;
  crush: number;
  tuck: number;
  run: number;
  motion: number;
}

export function canopyGun(cam: Camera, world: Axes, kick: number, slide: number, bore: number, load: Load) {
  const { R, U, F, scale } = basis(cam);
  const frame: Axes = [mul(R, CANOPY_SCALE), mul(U, CANOPY_SCALE), mul(F, -CANOPY_SCALE)];
  const eye: Point = [cam.x, cam.y, cam.z];
  const at = (x: number, y: number, z: number) => move(frame, [x, y, z], eye);
  const depth = 1.68 * scale;
  const zoom = sm((scale - 1.65) / 1.25);
  // Damp the heavy receiver at the elbow. The cell sinks ahead of it on impact, then
  // rebounds on the same half-second spring as the exterior. No oscillator or frame history.
  const gain = load.motion * (1 - zoom);
  const heave = gain * Math.min(0.17, 0.31 * load.sink + 0.16 * load.crush - 0.078 * load.tuck);
  const drift = gain * load.sway;
  const joint = at(1.68 - drift * 0.51, -1.21 + heave, -depth + 0.12 * gain * load.run);
  const shoulder = at(2.63 - drift, -2.09 - heave, -depth * 0.76);
  // Preserve a bounded amount of actual traverse in the optic's rolled basis through north.
  const yaw = -0.066 - 0.11 * dot(world[2], R);
  const pitch = 0.044 - 0.068 * dot(world[2], U);
  const gun = compose(frame, compose(turn(yaw), tilt(pitch)));
  const support = at(-1.94 - drift, -2.02 - heave, -depth * 0.77);
  const pole = move(frame, [-0.48, -0.6, -0.8]);

  return { ...stroke(gun, joint, kick, slide, bore), shoulder, support, pole };
}

// Cover the vertices in short sections. A single box overestimates the highest
// edge of a folded knee. The model is immutable and shared by every fitting.
type Section = { lo: V; hi: V };
const edges = new WeakMap<Model, Section[]>();
function sections(mesh: Model) {
  const cached = edges.get(mesh);
  if (cached) return cached;
  const boxes = new Map<number, Section>();
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += 8) {
    const x = v[i]!,
      y = v[i + 1]!,
      z = v[i + 2]!;
    // Ten-centimetre cells in local joint space. The key is used only when building the cache.
    const key = Math.floor(10 * x) + 32 * Math.floor(10 * y) + 1024 * Math.floor(10 * z);
    let item = boxes.get(key);
    if (!item) {
      item = { lo: [x, y, z], hi: [x, y, z] };
      boxes.set(key, item);
    }
    for (let j = 0; j < 3; j++) {
      item.lo[j] = Math.min(item.lo[j]!, v[i + j]!);
      item.hi[j] = Math.max(item.hi[j]!, v[i + j]!);
    }
  }
  const result = [...boxes.values()];
  edges.set(mesh, result);
  return result;
}

/** A tucked knee can cross the aim point on an oblique look down. Keep a small
 * cone clear in the lower glass. Move the whole assembly together in the ground
 * plane only by the overlap. The eye, exterior joints and foot contacts stay put. */
export function lowerGlass(pilot: G) {
  const depression = -pilot.cam.pitch;
  if (depression <= 0.12) return;
  const { cam } = pilot;
  const { R, U, F, scale } = basis(cam);
  const eye: Point = [cam.x, cam.y, cam.z];
  const ahead = norm([F[0], 0, F[2]]);
  // A tucked shin can already be on screen as the lower glass opens on a tablet.
  // Ease in from below even the tallest landscape viewport, then release the sill.
  const open = sm((depression - 0.12) / 0.26);
  const sill = ((1 - open) * (WIDE + 0.01)) / scale;
  // Three half-spaces enclose the reticle. Each link must lie wholly outside at least one.
  const planes = [-1, 0, 1].map((side) => {
    const n = along(along(U, R, side * open), F, sill + open * 0.071 * Math.hypot(1, side));
    return mul(n, 1 / Math.max(0.1, dot(n, ahead)));
  });
  const parts: { mesh: Model; axes: Axes; at: Point; color: Point }[] = [];
  let travel = 0;
  function add(mesh: Model, axes: Axes, at: Point, color: Point) {
    parts.push({ mesh, axes, at, color });
    const fromEye = sub(at, eye);
    const boxes = sections(mesh);
    let overlap = Infinity;
    for (const n of planes) {
      const x = dot(n, axes[0]),
        y = dot(n, axes[1]),
        z = dot(n, axes[2]);
      let top = -Infinity;
      for (const { lo, hi } of boxes) {
        top = Math.max(top, x * (x > 0 ? hi : lo)[0] + y * (y > 0 ? hi : lo)[1] + z * (z > 0 ? hi : lo)[2]);
      }
      overlap = Math.min(overlap, top + dot(n, fromEye));
      if (overlap <= travel) return;
    }
    travel = overlap;
  }
  function draw() {
    for (const { mesh, axes, at, color } of parts)
      pilot.model(mesh, ...axes, travel ? along(at, ahead, -travel) : at, color);
  }
  return { add, draw };
}
