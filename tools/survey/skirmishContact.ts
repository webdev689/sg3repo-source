// The renderer retains wrecks after Conquest clears its collision. Slide both the
// manual camera and return patrol around their last known hull pose. Local +z is forward.
import { SCALE } from '../../client/src/mission/field/meerkatGauge.ts';
import type { Unit } from './skirmish.ts';

type Body = Pick<Unit, 'kind' | 'yaw' | 'x' | 'z'>;

interface Pose {
  x: number;
  z: number;
}

const shoulder = 0.36;

export function hullClearance(body: Body, eye: Pose) {
  const dx = eye.x - body.x,
    dz = eye.z - body.z;
  const cos = Math.cos(body.yaw),
    sin = Math.sin(body.yaw);
  const right = dx * cos - dz * sin,
    ahead = dx * sin + dz * cos;
  // Frame::size, crates/mission/src/vehicle.rs. Use the rotated envelope so both
  // ends of a wreck stop the eye, while leaving a shoulder clear at broadside.
  const width = body.kind === 'meerkat' ? 1.1 * SCALE : 1.3;
  const length = body.kind === 'meerkat' ? 1.75 * SCALE : 2.52;
  const side = Math.abs(right) - width,
    end = Math.abs(ahead) - length;
  return { gap: Math.max(side, end), side, end, right, ahead, cos, sin };
}

function bound(eye: Pose) {
  eye.z = Math.min(49, Math.max(-11, eye.z));
  const cabinet = eye.z > 23.48 && eye.z < 26.52;
  eye.x = Math.min(cabinet ? 4.28 : 5.18, Math.max(-5.18, eye.x));
}

// A pair of wrecks can leave a slot narrower than the player's shoulders.
// Pushing against one face at a time then oscillates between the same two
// penetrations. Find the nearest free exit on either road axis instead.
function leaveGap(eye: Pose, units: readonly Body[]) {
  let best = Infinity;
  let exit: Pose | undefined;
  function consider(x: number, z: number) {
    const p = { x, z };
    bound(p);
    const d = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2;
    if (d >= best || units.some((u) => u.kind !== 'rifle' && hullClearance(u, p).gap < shoulder - 1e-9)) return;
    best = d;
    exit = p;
  }
  for (const car of units) {
    if (car.kind === 'rifle') continue;
    const { side, end, right, ahead, cos, sin } = hullClearance(car, eye);
    for (const sign of [-1, 1]) {
      const across = sign * (Math.abs(right) - side + shoulder) - right;
      const along = sign * (Math.abs(ahead) - end + shoulder) - ahead;
      if (Math.abs(cos) > 1e-8) {
        consider(eye.x + across / cos, eye.z);
        consider(eye.x, eye.z + along / cos);
      }
      if (Math.abs(sin) > 1e-8) {
        consider(eye.x + along / sin, eye.z);
        consider(eye.x, eye.z - across / sin);
      }
    }
  }
  return exit;
}

export function clearRoute(eye: Pose, units: readonly Body[]) {
  const pos = { x: eye.x, z: eye.z };
  bound(pos);
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const car of units) {
      if (car.kind === 'rifle' || Math.abs(car.x - pos.x) > 5 || Math.abs(car.z - pos.z) > 5) continue;
      const { gap, side, end, right, ahead, cos, sin } = hullClearance(car, pos);
      if (gap >= shoulder - 1e-9) continue;
      const across = Math.sign(right || 1) * (shoulder - side),
        forward = Math.sign(ahead || 1) * (shoulder - end);
      const x = pos.x,
        z = pos.z;
      const project = (lateral: boolean) => {
        pos.x = x + (lateral ? across * cos : forward * sin);
        pos.z = z + (lateral ? -across * sin : forward * cos);
        bound(pos);
      };
      project(side > end);
      // The closest face may be against the verge. In that case stay on the
      // street and step free of the exposed end.
      if (hullClearance(car, pos).gap < shoulder - 1e-9) project(side <= end);
      changed = true;
    }
    if (!changed) return pos;
  }
  return leaveGap(eye, units) ?? pos;
}
