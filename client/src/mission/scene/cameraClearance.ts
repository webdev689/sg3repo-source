// The boom and the sight line start at the same eye. Both use the room's collision
// surfaces. Only the boom needs a margin for the near plane and the decorative shell.
import { BRIDGE_MOUTH, BRIDGE_Z } from '../../platform/vessel.ts';
import { apron, height } from '../field/ground.ts';
import { jambs, type Gaps } from '../keel/pressureDoors.ts';
import { deckBlocks } from '../keel/keel.ts';
import { runs, type Stop } from '../passages.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import { caseLid, naveH, rackGate, rackSign, wreckH } from '../wreck/layout.ts';
import { torn } from '../wreck/tornRoof.ts';
import { depthOf } from './destruction.ts';
import { between } from './deckContact.ts';
import { field as terrain, outside, type Field } from './frame.ts';
import { ease, mix } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';

type Position = Pick<Camera, 'x' | 'y' | 'z'>;
const { min, max, hypot } = Math;
const radius = 0.15;
const crown = (s: Stop) => min(wreckH, 4.21 + max(0, s.r - 1.3) * 0.34);

class Sweep {
  readonly eye: Position;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly pad: number;
  readonly nearZ: number;
  readonly farZ: number;
  limit = 1;

  constructor(eye: Position, desired: Position, pad: number) {
    this.eye = eye;
    this.dx = desired.x - eye.x;
    this.dy = desired.y - eye.y;
    this.dz = desired.z - eye.z;
    this.nearZ = min(eye.z, desired.z) - pad;
    this.farZ = max(eye.z, desired.z) + pad;
    this.pad = pad;
  }

  // Intersect all three slab intervals. An endpoint check can jump a thin shutter
  // or the end of a wall when a shoulder switch takes us across a corner.
  box(x0: number, x1: number, z0: number, z1: number, top = Infinity, bottom = -Infinity) {
    if (this.farZ < z0 || this.nearZ > z1) return;
    const {
      eye: { x, y, z },
      dx,
      dy,
      dz,
      pad,
    } = this;
    x0 -= pad;
    x1 += pad;
    z0 -= pad;
    z1 += pad;
    top += pad;
    bottom -= pad;
    let lo = 0,
      hi = this.limit;
    if (!dx) {
      if (x < x0 || x > x1) return;
    } else {
      lo = max(lo, ((dx > 0 ? x0 : x1) - x) / dx);
      hi = min(hi, ((dx > 0 ? x1 : x0) - x) / dx);
    }
    if (!dz) {
      if (z < z0 || z > z1) return;
    } else {
      lo = max(lo, ((dz > 0 ? z0 : z1) - z) / dz);
      hi = min(hi, ((dz > 0 ? z1 : z0) - z) / dz);
    }
    if (!dy) {
      if (y < bottom || y > top) return;
    } else {
      lo = max(lo, ((dy > 0 ? bottom : top) - y) / dy);
      hi = min(hi, ((dy > 0 ? top : bottom) - y) / dy);
    }
    if (lo > hi) return;
    // A pivot next to a jamb can already touch its padded footprint. Let the
    // camera move away from that face, never further through the obstacle.
    if (
      lo === 0 &&
      pad &&
      ((x < x0 + pad && x + dx < x0) ||
        (x > x1 - pad && x + dx > x1) ||
        (z < z0 + pad && z + dz < z0) ||
        (z > z1 - pad && z + dz > z1) ||
        (y < bottom + pad && y + dy < bottom) ||
        (y > top - pad && y + dy > top))
    )
      return;
    this.limit = lo;
  }

  // Signed distance from a plane before and after clipping to its longitudinal span.
  plane(offset: number, rate: number, slope: number, lo: number, hi: number) {
    const gap = offset - this.pad * hypot(1, slope);
    if (gap + rate * lo < -1e-7) this.limit = min(this.limit, lo);
    else if (rate < 0 && gap + rate * hi < 0) this.limit = min(this.limit, max(lo, -gap / rate));
  }

  // Each pair of stops has two oblique sides and a sloping floor and crown.
  // Clip to the strip before testing its planes, including a purely lateral boom.
  strip(a: Stop, b: Stop) {
    const {
      eye: { x, y, z },
      dx,
      dy,
      dz,
    } = this;
    if ((z < b.z && z + dz * this.limit < b.z) || (z > a.z && z + dz * this.limit > a.z)) return;
    const lo = dz ? max(0, ((dz > 0 ? b.z : a.z) - z) / dz) : 0;
    const hi = dz ? min(this.limit, ((dz > 0 ? a.z : b.z) - z) / dz) : this.limit;
    const length = b.z - a.z,
      along = z - a.z;
    const left = (b.x - b.r - (a.x - a.r)) / length,
      right = (b.x + b.r - (a.x + a.r)) / length;
    const floor = (b.y - a.y) / length;
    this.plane(x - a.x + a.r - along * left, dx - dz * left, left, lo, hi);
    this.plane(a.x + a.r + along * right - x, dz * right - dx, right, lo, hi);
    this.plane(y - a.y - along * floor, dy - dz * floor, floor, lo, hi);
    if (!torn(a.z) || !torn(b.z)) {
      const roof = floor + (crown(b) - crown(a)) / length;
      // The shallow light housings beneath the crown are visual trim only.
      const trim = this.pad ? 0.32 : 0;
      this.plane(a.y + crown(a) + along * roof - trim - y, dz * roof - dy, roof, lo, hi);
    }
  }

  // Same X-linear faces as maze/grade.rs. Solve the actual crossing, so a path
  // above the deck at both ends cannot pass through the crest of a ramp.
  ramp(s: Run['ramps'][number]) {
    if (this.nearZ > s.z1 || this.farZ < s.z0) return;
    const {
      eye: { x, y, z },
      dx,
      dy,
      dz,
      pad,
    } = this;
    const slope = (s.y1 - s.y0) / (s.x1 - s.x0),
      rate = dy - dx * slope;
    if (rate >= 0) return;
    const t = (s.y0 + (x - s.x0) * slope + pad * hypot(1, slope) - y) / rate;
    if (t < 0 || t > this.limit) return;
    const u = x + dx * t,
      v = z + dz * t;
    if (u >= s.x0 && u <= s.x1 && v >= s.z0 && v <= s.z1) this.limit = t;
  }

  hall(z0: number, z1: number, half: number, ceiling: number) {
    this.box(-Infinity, -half, z0, z1);
    this.box(half, Infinity, z0, z1);
    this.box(-Infinity, Infinity, z0, z1, Infinity, ceiling);
  }
}

function obstacles(s: Sweep, run: Run, drill: boolean) {
  for (const p of run.cover ?? []) {
    if (!p.hp) continue;
    const w = p.side ? 0.34 : 0.48,
      d = p.side ? 0.48 : 0.34;
    s.box(p.x - w, p.x + w, p.z - d, p.z + d, p.high, 0);
  }
  if (drill || s.farZ < -48) return;
  for (const { x, y, z, w, broken } of run.hollow?.seals ?? []) {
    if (broken < 0) s.box(x - w / 2, x + w / 2, z - 0.18, z + 0.18, wreckH + y, y);
  }
  if (run.contactClosed) s.box(-3.4, 3.4, 283.82, 284.18, wreckH, 0);
  if (run.rack) {
    const { x, z: at } = run.rack.supply;
    s.box(x - 0.455, x + 0.455, at - 0.25, at + 0.25, 0.19, 0);
    if (s.pad > 0) {
      // The lid tips away from the aisle, so allow for both upper corners.
      const lid = at - caseLid.offset;
      const side = caseLid.width / 2;
      s.box(x - side, x + side, lid - 0.08, lid + 0.08, caseLid.y + caseLid.height / 2, 0.18);
      const first = run.rack.slots[0];
      if (first && run.rack.broken >= 0) {
        const center = first.z - rackSign.offset;
        const half = rackSign.width / 2;
        // Also keep the lens below the crossbar and between the side posts.
        s.box(
          -half,
          half,
          center - 0.12,
          center + 0.12,
          rackSign.y + rackSign.height / 2,
          rackSign.y - rackSign.height / 2,
        );
        s.hall(center - 0.21, center + 0.21, Math.abs(first.x) - 0.115, 4.2);
        s.hall(rackGate.z - 0.3, rackGate.z + 0.3, rackGate.halfWidth, 3.59);
      }
    }
    const { halfWidth, z, halfDepth, height, halfBay } = rackGate;
    if (run.rack.broken < 0) s.box(-halfWidth, halfWidth, z - halfDepth, z + halfDepth, wreckH, 0);
    else {
      for (const bay of run.rack.slots) {
        s.box(bay.x < 0 ? -4 : bay.x, bay.x < 0 ? bay.x : 4, bay.z - halfBay, bay.z + halfBay, height, 0);
      }
    }
  }
  for (const w of run.walls ?? []) {
    if (w.kind === 'frag' && w.broken >= 0) continue;
    s.box(w.x - w.w / 2, w.x + w.w / 2, w.z - w.d / 2, w.z + w.d / 2, w.high, w.base ?? 0);
  }
  for (const ramp of run.ramps ?? []) s.ramp(ramp);
  for (const passage of runs) {
    if (s.nearZ > passage[0]!.z || s.farZ < passage.at(-1)!.z) continue;
    for (let i = 1; i < passage.length; i++) s.strip(passage[i - 1]!, passage[i]!);
  }
}

/** Fraction to the first wall, cover panel, inclined deck or passage surface along the shot. */
export function shotClearance(run: Run, eye: Position, desired: Position, drill = false): number {
  const s = new Sweep(eye, desired, 0);
  obstacles(s, run, drill || !!terrain);
  if (terrain) {
    const low = min(eye.y, desired.y),
      high = max(eye.y, desired.y);
    for (const index of between(terrain, eye, desired)) {
      const part = terrain.solids[index]!;
      if (part.y + part.h / 2 < low || part.y - part.h / 2 - 0.16 > high || !terrain.stands(index)) continue;
      s.limit = min(s.limit, obstruction(part, eye, desired, 0));
    }
  }
  return s.limit;
}

// The rear hatch, crushed seat and headrest in wreck/stretcher.ts. Keep the
// low cushion separate so a standing camera passes cleanly over the chair.
function wake(s: Sweep, run: Run, shift: number) {
  s.box(-Infinity, Infinity, shift + 5.25, Infinity);
  s.box(-0.56, 0.7, shift + 0.02, shift + 0.86, 0.37);
  s.box(-0.48, 0.73, shift + 0.28, shift + 0.78, 1.37);
  if (!shift) return;
  const r = run.rescue;
  if (!r) return;
  // Keep the camera on the rendered side of the live bus. Its plates disappear
  // on the flash, before the blast animation is over.
  if (
    r.phase === 'find' ||
    r.phase === 'lift' ||
    r.phase === 'carry' ||
    r.phase === 'lower' ||
    (r.phase === 'blast' && r.age < 0.52)
  ) {
    s.box(-3.4, 3.4, 425.73, 426.38);
  }
  s.hall(425.73, 426.25, 3.16, 3.94);
}

function hangar(s: Sweep, low: number, high: number) {
  if (s.nearZ > high || s.farZ < low) return;
  s.hall(low, high, 29.62, 8);
  // The end walls have 84 cm pilasters on the bay side, outside the centre aisle.
  s.hall(low, low + 0.84, 3.4, wreckH);
  s.hall(high - 0.84, high, 3.4, wreckH);
}

function wreck(s: Sweep, run: Run, drill: boolean) {
  s.plane(s.eye.y, s.dy, 0, 0, s.limit);
  if (drill) {
    wake(s, run, 0);
    s.hall(-16, 6, 3.05, wreckH);
    s.hall(-33, -31, 3.05, wreckH);
    hangar(s, -31, -16);
    hangar(s, -48, -33);
  } else {
    if (s.farZ >= 425) wake(s, run, 430);
    s.hall(426, 436, 3.05, wreckH);
    s.hall(284, 302, 3.05, wreckH);
    // The intake frame and its lintel remain after the pressure leaves tear free.
    s.hall(283.4, 284.7, 2.74, 3.71);
    hangar(s, 189, 204);
    hangar(s, 62, 77);
  }
  if (s.nearZ > -48) return;
  s.hall(-52, -48, 3.05, wreckH);
  s.hall(-80, -52, 8.1, naveH);
  s.hall(-86, -79.4, 2.39, 3.99);
  s.box(-Infinity, Infinity, -Infinity, -86);
  // The nave's banks of pressure cylinders, and the two moving leaves of
  // the vault seal. Its opening follows the same release curve as aperture().
  const leaf = 1.25 + 2.65 * ease(((run.door ?? 0) - 0.13) / 0.87);
  for (const side of [-1, 1]) {
    for (let z = -79; z < -52; z += 6) {
      const x = 8.19 * side;
      s.box(x - 0.45, x + 0.45, z - 1.05, z + 1.05, 7.59);
    }
    const x = leaf * side;
    s.box(x - 1.255, x + 1.255, -80.14, -79.41, 4.11);
  }
}

function exterior(s: Sweep, run: Run, desired: Position) {
  // The beached bow and its two banks of machinery. The rest of the fighting
  // apron is free of scenery, with a raised relay and deformable ground.
  s.box(-14, 14, -86.17, Infinity);
  s.box(-13, -3.1, -87.38, -86);
  s.box(3.1, 13, -87.38, -86);
  if (min(s.eye.y, desired.y) > radius + 0.122 && apron(desired.x, desired.z)) return;
  const cuts = run.craters ?? [];
  const above = (t: number) => {
    const x = s.eye.x + s.dx * t,
      z = s.eye.z + s.dz * t;
    const level = hypot(x, z + 101) < 1.83 ? 0.122 : height(x, z) - depthOf(cuts, x, z);
    return s.eye.y + s.dy * t > level + radius;
  };
  // Soil is curved inside blast craters. Bracket the first contact to within
  // half a near-plane margin, then refine it to avoid visible distance steps.
  const count = max(1, Math.ceil((s.limit * hypot(s.dx, s.dy, s.dz) * 2) / radius));
  for (let i = 1; i <= count; i++) {
    let b = (i / count) * s.limit;
    if (above(b)) continue;
    let a = ((i - 1) / count) * s.limit;
    for (let j = 0; j < 8; j++) {
      const mid = (a + b) / 2;
      if (above(mid)) a = mid;
      else b = mid;
    }
    s.limit = a;
    return;
  }
}

// The annulus from deck.rs ends at the mouth of the old passage. Intersect the
// full boom with the table and outer rail, including a chord with both ends clear.
function bridge(s: Sweep) {
  s.hall(BRIDGE_MOUTH, -5, 1.5, 3.15);
  if (s.nearZ > BRIDGE_MOUTH) return;
  const { eye, dx, dz, pad } = s;
  const x = eye.x,
    z = eye.z - BRIDGE_Z;
  const length2 = dx * dx + dz * dz;
  if (length2 > 0) {
    const dot = x * dx + z * dz;
    const cross = x * dz - z * dx;
    const table = (1.68 + pad) ** 2 * length2 - cross * cross;
    if (dot < 0 && table > 0) s.limit = min(s.limit, max(0, (-dot - Math.sqrt(table)) / length2));
    const rail = (5.71 - pad) ** 2 * length2 - cross * cross;
    if (rail >= 0) {
      const exit = (-dot + Math.sqrt(rail)) / length2;
      // The aft opening continues past the ring. Its jambs take over here.
      if (exit >= 0 && eye.z + exit * dz < BRIDGE_MOUTH) s.limit = min(s.limit, exit);
    }
  }
  // The window pads' emitters sit above the scanner's 4.06 m clearance.
  s.box(-Infinity, Infinity, -Infinity, BRIDGE_MOUTH, Infinity, 4.06);
}

// The Keel uses a separate coordinate system. Match deck.rs at both thresholds
// and the crew terminal recess, keeping the lens below the pressure ribs.
export function deckClearance(eye: Position, desired: Position, blocks: ReturnType<typeof deckBlocks>, gaps?: Gaps) {
  const s = new Sweep(eye, desired, radius);
  s.plane(eye.y, s.dy, 0, 0, 1);
  bridge(s);
  s.box(-Infinity, Infinity, 20.6065, Infinity);
  s.hall(5, 21, 8, 3.98);
  s.hall(-5, -2.2, 1.9, 3.23);
  s.hall(2.2, 5, 1.9, 3.23);
  s.hall(-2.2, 2.2, 3.25, 3.23);
  s.box(-Infinity, -1.9, -2.2, 2.2);
  for (const z of [-5, 5]) {
    s.hall(z - 0.094, z + 0.094, 1.5, 3.15);
    s.box(1.508, 1.7955, z - 0.3095, z + 0.3095);
    s.box(-1.7955, -1.508, z - 0.3095, z + 0.3095);
  }
  // Test the moving leaves as well as the fixed surround, including a partially open seal.
  if (gaps)
    for (const i of [0, 1] as const) {
      const z = jambs[i],
        gap = gaps[i];
      if (gap >= 1.5) continue;
      s.box(-1.54, -gap, z - 0.11, z + 0.11);
      s.box(gap, 1.54, z - 0.11, z + 0.11);
    }
  for (const b of blocks) {
    s.box(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  }
  return s.limit;
}

/** `at` as something that stands there turned by `yaw` has it. */
function about({ x, z, yaw }: Field['solids'][number], at: Position) {
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  return { x: (at.x - x) * cos - (at.z - z) * sin, y: at.y, z: (at.x - x) * sin + (at.z - z) * cos };
}

// Transform the eye and the end of the boom into flight space. A stair is just the
// inclined 16 cm deck under the treads. Both aiming and the boom can pass under it.
function obstruction(part: Field['solids'][number], eye: Position, desired: Position, pad: number) {
  const a = about(part, eye),
    b = about(part, desired);
  const { w, d, y, h, stair } = part;
  if (stair) {
    const slope = (stair * h) / d;
    a.y -= slope * a.z;
    b.y -= slope * b.z;
  }
  const s = new Sweep(a, b, pad);
  s.box(-w / 2, w / 2, -d / 2, d / 2, stair ? y : y + h / 2, stair ? y - 0.16 : y - h / 2);
  return s.limit;
}

/** The same on a mission's own ground, among whatever stands within `reach`, a boom's length, of `around`. */
export function groundClearance(field: Field, around: Position, reach = 7): typeof cameraClearance {
  const near = field.solids.filter(
    (part, index) =>
      Math.abs(part.y - around.y) < reach + part.h / 2 &&
      Math.abs(part.x - around.x) < reach + (part.w + part.d) / 2 &&
      hypot(part.x - around.x, part.z - around.z) < reach + hypot(part.w, part.d) / 2 &&
      field.stands(index),
  );
  const steps = Math.ceil((6 * reach) / 7);
  return (_run, eye, desired) => {
    let clear = 1;
    for (const part of near) {
      clear = min(clear, obstruction(part, eye, desired, radius));
    }
    const under = (t: number) => {
      const [x, z] = [mix(eye.x, desired.x, t), mix(eye.z, desired.z, t)];
      const y = mix(eye.y, desired.y, t);
      return y < field.height(x, z, y) + 2 * radius;
    };
    // Open ground does not rise and fall within a step of about a metre, and where it is met is found to a few
    // centimetres, so that the boom does not jump from step to step.
    for (let i = 1; i <= steps; i++) {
      let [free, met] = [((i - 1) / steps) * clear, (i / steps) * clear];
      if (!under(met)) continue;
      for (let j = 0; j < 5; j++) {
        const mid = (free + met) / 2;
        if (under(mid)) met = mid;
        else free = mid;
      }
      return free;
    }
    return clear;
  };
}

/** How far off a mission's ground is looked over for what hides the sky, metres, and in how many steps. */
const horizon = 700;
const strides = 90;
/** Whether nothing on a mission's ground hides the sky the way `way` points from `eye`. */
export function skyClear(field: Field, eye: Position, [x, y, z]: readonly [number, number, number]) {
  const far = horizon / hypot(x, y, z);
  const there = { x: eye.x + x * far, y: eye.y + y * far, z: eye.z + z * far };
  for (let i = 1; i <= strides; i++) {
    // Finer near the eye, where a rise hides more.
    const t = (i / strides) ** 2;
    const y = mix(eye.y, there.y, t);
    if (y < field.height(mix(eye.x, there.x, t), mix(eye.z, there.z, t), y)) return false;
  }
  const [ax, az] = [there.x - eye.x, there.z - eye.z],
    flat = hypot(ax, az) || 1;
  return !field.solids.some((part, index) => {
    // Only what stands across the line of sight, and high enough to reach it.
    const [px, pz] = [part.x - eye.x, part.z - eye.z],
      wide = hypot(part.w, part.d) / 2,
      along = (px * ax + pz * az) / flat;
    if (along < -wide || Math.abs(px * az - pz * ax) / flat > wide || !field.stands(index)) return false;
    if (eye.y + ((along - wide) / flat) * (there.y - eye.y) > part.y + part.h / 2) return false;
    return obstruction(part, eye, there, 0) < 1;
  });
}

/** Maximum safe fraction of the complete eye-to-lens segment, including shoulder offset. */
export function cameraClearance(run: Run, eye: Position, desired: Position, drill = false): number {
  if (stageOf(run.step).screen === 'hub') return deckClearance(eye, desired, deckBlocks());
  const s = new Sweep(eye, desired, radius);
  obstacles(s, run, drill);
  if (outside(run)) exterior(s, run, desired);
  else wreck(s, run, drill);
  return s.limit;
}
