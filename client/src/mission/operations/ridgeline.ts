import type { Camera } from '../render/g.ts';
import type { Operation } from './layout.ts';

// Clearance lower bound through a broad ridge. Test a distant object's entire
// angular interval against the same foreground shelf. Never clip the horizon,
// a nearby cell, the shadow pass or the underside of a bridge.
export function ridgeScreen(op: Operation) {
  const n = 128,
    depth = [80, 148, 232, 346],
    slopes = depth.map(() => new Float32Array(n));
  let cx = Infinity,
    cz = Infinity,
    cy = Infinity;
  const tau = Math.PI * 2;
  function refresh(cam: Camera) {
    if (Math.hypot(cx - cam.x, cz - cam.z) < 5 && Math.abs(cy - cam.y) < 2) return;
    cx = cam.x;
    cz = cam.z;
    cy = cam.y;
    for (const [i, d] of depth.entries()) {
      const values = slopes[i]!;
      for (let j = 0; j < n; j++) {
        let bottom = Infinity;
        const steps = Math.ceil((tau * d) / n / 4);
        for (let k = 0; k <= steps; k++) {
          const a = (tau * (j + k / steps)) / n;
          const x = cx + Math.cos(a) * d,
            z = cz + Math.sin(a) * d;
          if (Math.max(Math.abs(x), Math.abs(z)) >= op.radius - 18) {
            bottom = -Infinity;
            break;
          }
          bottom = Math.min(bottom, op.height(x, z));
        }
        // Only high silhouettes occlude. Reserve 16 m for parallax and fine relief.
        values[j] = (bottom - cy - 16) / (d + 6);
      }
    }
  }
  return (cam: Camera, x: number, z: number, r: number, top: number) => {
    const dx = x - cam.x,
      dz = z - cam.z;
    const near = Math.hypot(dx, dz) - r;
    if (near < 310 || !Number.isFinite(near)) return false;
    refresh(cam);
    const center = (Math.atan2(z - cz, x - cx) * n) / tau,
      width = (Math.asin(Math.min(1, (r + 10) / (near + r - 6))) * n) / tau;
    const required = Math.max(0.018, (top + 7 - cam.y) / (near - 6));
    for (const [i, d] of depth.entries()) {
      if (d > near - 44) continue;
      const values = slopes[i]!;
      let blocked = true;
      for (let k = Math.floor(center - width); k <= Math.floor(center + width); k++) {
        if (values[(k + n) % n]! <= required) {
          blocked = false;
          break;
        }
      }
      if (blocked) return true;
    }
    return false;
  };
}
