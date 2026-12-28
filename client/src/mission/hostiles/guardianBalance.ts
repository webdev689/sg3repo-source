// Transitions are cosmetic, local to one shell. Do not interpolate the room's
// bearing, hurt boxes, claw contact or the two authored fall tracks.
import type { Host } from '../run.ts';
import { ease, enemySize } from '../scene/shared.ts';
import { footPrint, handPrint } from './guardianDigits.ts';
import type { Anatomy } from './guardianPose.ts';
import { lerp, type V } from './guardianSculpt.ts';

type Position = Pick<Host, 'x' | 'z' | 't' | 'bearing'>;
type Sample = Position & { m: Anatomy };
const scale = enemySize.bulwark / 172;
const { cos, sin, hypot, min, abs, PI } = Math;

function settle(m: Anatomy, start: Anatomy, u: number) {
  const blend = ease(u);
  for (const [i, leg] of m.legs.entries()) {
    const old = start.legs[i]!;
    const dx = old.ankle[0] - leg.ankle[0],
      dz = old.ankle[2] - leg.ankle[2];
    // Keep the supporting pair down until the other pair can take the load.
    const supporting = (blend < 0.5 ? old : leg).flight === 0;
    const height = supporting ? 0 : min(5, hypot(dx, dz) * 0.34) * sin(PI * blend);
    leg.ankle = lerp(old.ankle, leg.ankle, blend);
    leg.knee = lerp(old.knee, leg.knee, blend);
    leg.flight = old.flight * (1 - blend) + leg.flight * blend;
    if (supporting) {
      leg.ankle[1] = 12;
      leg.flight = 0;
    } else leg.ankle[1] += height;
    leg.knee[1] += height * 0.64;
  }
  for (const [i, arm] of m.arms.entries()) {
    const old = start.arms[i]!;
    arm.elbow = lerp(old.elbow, arm.elbow, blend);
    arm.wrist = lerp(old.wrist, arm.wrist, blend);
    for (const key of ['footfall', 'opening', 'spread', 'twist'] as const)
      arm[key] = old[key] * (1 - blend) + arm[key] * blend;
  }
}

export class GuardianBalance {
  private last?: Sample;
  private from: Anatomy | undefined;
  private since = 0;
  private pivot = false;
  get moving() {
    return !!this.from || this.pivot;
  }
  apply(e: Position, m: Anatomy) {
    const prev = this.last;
    const yaw = e.bearing ?? 0;
    this.last = { x: e.x, z: e.z, t: e.t, bearing: yaw, m };
    const returning = this.pivot;
    this.pivot = false;
    const dt = prev ? e.t - prev.t : 0;
    if (
      !prev ||
      dt <= 0 ||
      dt > 0.14 ||
      prev.m.form !== m.form ||
      m.dead ||
      prev.m.dead ||
      m.action === 'attack' ||
      hypot(prev.x - e.x, prev.z - e.z) > 1.25
    ) {
      this.from = undefined;
      return;
    }
    if (prev.m.action !== m.action) {
      // A late snapshot midway through the warning must display its tell immediately.
      this.from = m.action === 'windup' && m.t > 0.15 ? undefined : prev.m;
      this.since = e.t - min(0.035, dt);
    }
    if (this.from) {
      const u = (e.t - this.since) / 0.16;
      if (u >= 1) this.from = undefined;
      else settle(m, this.from, u);
    }
    if (m.action === 'windup' && !this.from) return;
    // Counter-rotate a loaded footprint around the body. Above its reach,
    // lift the digit for a pivot instead of scraping a planted claw sideways.
    const delta = (prev.bearing ?? 0) - yaw;
    const dx = ((prev.x - e.x) * cos(yaw) - (prev.z - e.z) * sin(yaw)) / scale;
    const dz = ((prev.x - e.x) * sin(yaw) + (prev.z - e.z) * cos(yaw)) / scale;
    let liftBudget = m.legs.filter((l) => l.ankle[1] <= 12).length - 2;
    const plant = (prior: V, at: V, tip: V, bend: V, foot: boolean) => {
      if (prior[1] > 0.04 || at[1] > 0.04) return;
      const x = dx + cos(delta) * prior[0] + sin(delta) * prior[2] - at[0];
      const z = dz - sin(delta) * prior[0] + cos(delta) * prior[2] - at[2];
      const length = hypot(x, z);
      if (length < 0.015) return;
      const returningToRest = returning && !m.walk && abs(delta) < 0.001;
      if ((length > 10 || this.from || returningToRest) && (!foot || liftBudget > 0)) {
        // On a fast turn a support foot may have to swivel while bearing
        // weight. Never manufacture a jump to account for a change in yaw.
        if (foot) liftBudget--;
        const lift = min(8, length * 0.54);
        tip[1] += lift;
        bend[1] += lift * 0.63;
      } else {
        const hold = min(1, 20 / length);
        tip[0] += x * hold;
        tip[2] += z * hold;
        bend[0] += 0.54 * x * hold;
        bend[2] += 0.54 * z * hold;
      }
      this.pivot = true;
    };
    if (returning || abs(delta) > 0.001 || m.walk || this.from) {
      for (const [i, l] of m.legs.entries())
        plant(footPrint(prev.m, prev.m.legs[i]!), footPrint(m, l), l.ankle, l.knee, true);
      for (const [i, a] of m.arms.entries()) {
        const before = a.wrist[1];
        plant(handPrint(prev.m, prev.m.arms[i]!), handPrint(m, a), a.wrist, a.elbow, false);
        // Lifting the wrist must also release the pinned fingertips.
        if (a.wrist[1] > before) a.footfall = Math.max(a.footfall, (a.wrist[1] - before) / 16);
      }
    }
  }
}
