// The simulation reports a stop in world space. Only attach it to geometry
// that still exists in this snapshot, including the lips of an open breach.
import { norm, type V } from '../ordnance/kit.ts';
import { boxFace, clipped, type Marks, type StrikePoint } from '../ordnance/marks.ts';
import { runs, section } from '../passages.ts';
import type { Run } from '../run.ts';
import { spanAt } from '../vehicles/roadBreaks.ts';
import { crown } from '../wreck/ductMount.ts';
import { inHangar, naveH, rackGate, wreckH } from '../wreck/layout.ts';
import { torn } from '../wreck/tornRoof.ts';

const near = (n: number) => Math.abs(n) < 0.003;
type Box = Omit<Parameters<typeof boxFace>[0], 'yaw'>;

export function wreckMark(marks: Marks, hit: StrikePoint, run: Run, drill: boolean) {
  const [x, y, z] = hit.at;
  const plate = (face: V, at = hit.at) => marks.hole({ ...hit, at, face, material: 'metal' });
  const box = (part: Box, valid: (s: Run) => boolean, material: 'metal' | 'stone' = 'metal') => {
    const on = boxFace({ ...part, yaw: 0 }, hit.at);
    if (!on) return false;
    marks.hole({ ...hit, face: on.face, size: clipped(hit.size, on.edge), material, valid });
    return true;
  };
  if (run.pursuit) {
    for (const [i, span] of (run.pursuit.hazards ?? []).entries()) {
      if (span.kind !== 'support' || span.broken !== null || Math.abs(z - span.z) > 2.31) continue;
      const { left, right } = spanAt(run.pursuit.road, span.x, span.z);
      const up = (s: Run) => {
        const h = s.pursuit?.hazards?.[i];
        return h?.broken === null && h.z === span.z;
      };
      const slab = { x: (left + right) / 2, y: span.y + 5.34, z: span.z, w: right - left, h: 0.81, d: 4.6 };
      if (box(slab, up, 'stone')) return;
      for (const side of [-1, 1])
        if (box({ ...slab, z: span.z + side * 2.12, y: span.y + 5.88, h: 0.34, d: 0.31 }, up)) return;
    }
    return;
  }
  for (const [i, panel] of (run.cover ?? []).entries()) {
    if (panel.hp <= 0) continue;
    const { x, z, side, high } = panel;
    if (
      box({ x, y: high / 2, z, w: side ? 0.68 : 0.96, h: high, d: side ? 0.96 : 0.68 }, (s) => {
        const p = s.cover[i];
        return !!p && p.hp > 0 && p.x === x && p.z === z;
      })
    )
      return;
  }
  for (const [i, wall] of (run.walls ?? []).entries()) {
    if (wall.broken >= 0 || wall.turbine) continue;
    const { x, z, w, d, base = 0, high } = wall;
    if (
      box({ x, y: (base + high) / 2, z, w, d, h: high - base }, (s) => {
        const p = s.walls[i];
        return (
          !!p &&
          p.broken < 0 &&
          p.x === x &&
          p.z === z &&
          (p.base ?? 0) === base &&
          p.high === high &&
          p.w === w &&
          p.d === d
        );
      })
    )
      return;
  }
  if (run.contactClosed && box({ x: 0, y: wreckH / 2, z: 284, w: 6.8, h: wreckH, d: 0.36 }, (s) => !!s.contactClosed))
    return;
  if (
    run.rack &&
    run.rack.broken < 0 &&
    near(Math.abs(z - rackGate.z) - rackGate.halfDepth) &&
    Math.abs(x) < rackGate.halfWidth &&
    y < wreckH
  ) {
    marks.hole({
      ...hit,
      at: [x, y, z < rackGate.z ? z : rackGate.z],
      face: [0, 0, Math.sign(z - rackGate.z)],
      material: 'metal',
      valid: (s) => !!s.rack && s.rack.broken < 0,
    });
    return;
  }
  for (const ramp of run.ramps ?? []) {
    const { x0, x1, z0, z1, y0, y1 } = ramp;
    if ((x - x0) * (x - x1) > 0 || (z - z0) * (z - z1) > 0 || x0 === x1) continue;
    const slope = (y1 - y0) / (x1 - x0);
    if (near(y - y0 - (x - x0) * slope)) return plate(norm([-slope, 1, 0]));
  }
  const stop = !drill && section(z);
  if (stop) {
    for (const path of runs)
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!,
          b = path[i]!;
        if (z > a.z || z < b.z) continue;
        const side = Math.sign(x - stop.x);
        const length = b.z - a.z;
        if (near(Math.abs(x - stop.x) - stop.r)) {
          const slope = (b.x - a.x + side * (b.r - a.r)) / length;
          return plate(norm([-side, 0, side * slope]));
        }
        const rise = (b.y - a.y) / length;
        const roof = rise + (crown(b) - crown(a)) / length;
        if (!torn(z) && near(y - a.y - crown(a) - roof * (z - a.z))) return plate(norm([0, -1, roof]));
        if (rise && near(y - stop.y)) return plate(norm([0, 1, -rise]));
      }
    return;
  }

  // Outside the connectors the room marches in 18 cm steps against the safe
  // envelope. Seat the decal on the rendered shell behind that envelope.
  if (z < -80) return;
  const bay = drill ? inHangar(z) : (z >= 189 && z <= 204) || (z >= 62 && z <= 77);
  const nave = z < -52.4;
  const ceiling = bay ? 8 : nave ? naveH : wreckH;
  const width = bay ? 30 : nave ? 9 : 4;
  const side = Math.sign(x);
  const margin = bay && !drill ? 29.3 : nave ? 7.75 : 3;
  const over = Math.abs(x) - margin;
  const chamfer = bay ? 0 : nave ? 2.25 : 1.08;
  if (over >= 0 && over <= 0.181 && y >= 0 && y < ceiling) {
    const bevel = Math.max(0, y - ceiling + chamfer);
    if (bevel > 0) return plate(norm([-side, -1, 0]), [side * (width - bevel), y, z]);
    if (!bay && y < 0.68) return plate(norm([-side, 0.43 / 0.68, 0]), [side * (width - 0.43 * (1 - y / 0.68)), y, z]);
    return plate([-side, 0, 0], [side * width, y, z]);
  }
  if (y >= (nave ? 9.05 : 4.6) && Math.abs(x) < width - chamfer) return plate([0, -1, 0], [x, ceiling, z]);
  if (!drill && Math.abs(x) > 4 && Math.abs(x) < 30 && y > 0 && y < 8)
    for (const end of [189, 204, 62, 77])
      if (Math.abs(z - end) < 1.181) return plate([0, 0, end === 189 || end === 62 ? 1 : -1], [x, y, end]);
}
