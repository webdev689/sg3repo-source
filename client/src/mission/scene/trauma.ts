// Local Blood v2 presentation follows mission ticks, even across frames the GPU does not present.
// Its floor and actor bindings live exactly as long as this run's sparks.
import { deckLevel } from '../wreck/incline.ts';
import type { MissionEnemy, MissionState } from '../../rules/mission.ts';
import { Hostiles } from '../hostiles/hostiles.ts';
import type { Particle, Spot, Trace } from '../run.ts';
import { atan2, clamp, cos, hypot, max, min, pi, sin } from './shared.ts';

type Sample = Pick<MissionState, 'p' | 'host' | 't' | 'trace' | 'frag' | 'support'> &
  Partial<Pick<MissionState, 'ramps'>>;
export type Cut = Spot & {
  born: number;
  yaw: number;
  side: number;
  height: number;
  width: number;
  lift: number;
  tier: number;
};
type Wound = { next: number; pressure: number; latest: Cut; hp: number; sites: Cut[] };
type Boot = Spot & { born: number; direction: number; strength: number };
const deposits = new WeakMap<Particle[], Trauma>();
export const surfaceFor = (fx: Particle[]) => deposits.get(fx);
export const dryTime = 22;

function angleOf(e: MissionEnemy, from: Spot) {
  return atan2(e.x - from.x, from.z - e.z);
}

// Assisted aim can land in padding outside the painted cel. Bring it back to the
// nearest region of the silhouette before placing a wound or ejecting a fragment.
function cutAt(e: MissionEnemy, s: Sample, shot: Trace | null): Cut {
  const bug = e.kind === 'skitter',
    boss = e.kind === 'bulwark',
    lift = e.lift ?? 0,
    impact = s.support?.impact,
    blast = impact?.slot === 3 && impact.age < 0.1 ? impact : s.frag && s.frag.age >= 1.48 ? s.frag : null,
    yaw = shot ? s.p.yaw : angleOf(e, blast ?? s.p),
    h = shot ? shot.y - lift : bug ? 0.37 : 1.06,
    height = boss && shot ? shot.y : bug ? clamp(h, 0.22, 0.55) : clamp(h, 0.26, 1.47),
    lateral = shot ? cos(yaw) * (shot.x - e.x) + sin(yaw) * (shot.z - e.z) : 0,
    side = Math.abs(lateral) > 0.03 ? Math.sign(lateral) : e.id & 1 ? 1 : -1,
    radius = bug ? 0.29 : height > 1.25 ? 0.07 : height < 0.72 ? 0.13 : 0.23,
    width = boss ? lateral : clamp(lateral, -radius, radius),
    born = shot?.born ?? s.t - (e.hp <= 0 ? e.age : 0.16 - e.hurt);
  return {
    x: e.x + cos(yaw) * width,
    z: e.z + sin(yaw) * width,
    born,
    yaw,
    side,
    height,
    width,
    lift: max(0, lift - deckLevel(s.ramps ?? [], e.x, e.z)),
    tier: e.hp <= 0 ? (shot && shot.kind !== 'Gatling' ? 2 : 3) : e.hp < e.full * 0.5 ? 1 : 0,
  };
}

export class Trauma {
  readonly wounds = new Map<number, Wound>();
  readonly spray: Cut[] = [];
  readonly drips: Cut[] = [];
  readonly prints: Boot[] = [];
  private last = -1;
  private step: Spot | null = null;
  private left = 0;
  private boots = [3, 3];

  advance(s: Sample) {
    if (s.t <= this.last) return;
    const shot = s.trace?.impact && s.trace.born > this.last && s.t - s.trace.born <= 0.12 ? s.trace : null;
    for (const e of s.host) {
      if (e.t < 0 || e.hp >= e.full) continue;
      let w = this.wounds.get(e.id);
      if (!w || w.hp > e.hp) {
        if (!w && (e.hp > 0 ? e.hurt <= 0 : e.age > 0.18)) continue;
        const direct =
          shot?.organic && hypot(shot.x - e.x, shot.z - e.z) < (e.kind === 'bulwark' ? 3.2 : 1.12) ? shot : null;
        // The Bulwark owns its shoulder leaks and dissolution. Only add contact spray there.
        if (e.kind === 'bulwark' && !direct) continue;
        const c = cutAt(e, s, direct);
        const sites = w?.sites ?? [];
        const prior = sites.findIndex((a) => Math.abs(a.height - c.height) < 0.26 && a.side === c.side);
        const pressure = min(1.75, 1 + (prior >= 0 ? 0.43 * (w?.pressure ?? 0) : 0));
        if (prior >= 0) sites.splice(prior, 1);
        sites.push(c);
        this.spray.push(c);
        w = { latest: c, pressure, next: c.born + 0.1, hp: e.hp, sites };
        this.wounds.set(e.id, w);
      }
      if (e.hp <= 0 || e.kind === 'bulwark' || s.t < w.next) continue;
      const a = w.latest,
        flow = w.pressure * (1 - (s.t - a.born) / dryTime);
      if (flow < 0.06) continue;
      this.drips.push({
        ...a,
        x: e.x + cos(s.p.yaw) * a.width,
        z: e.z + sin(s.p.yaw) * a.width,
        lift: max(0, (e.lift ?? 0) - deckLevel(s.ramps ?? [], e.x, e.z)),
        yaw: s.p.yaw,
        born: s.t,
      });
      w.next = s.t + max(0.15, ((e.status === 'walk' ? 2.45 : 5) + (e.id % 4)) / 20 / flow);
    }
    this.soles(s);
    this.last = s.t;
    for (const [list, limit] of [
      [this.spray, 72],
      [this.drips, 64],
      [this.prints, 48],
    ] as const) {
      if (list.length > limit) list.splice(0, list.length - limit);
    }
  }

  private soles({ p, t, host, ramps = [] }: Sample) {
    if (
      !this.step ||
      (p.motion && (p.motion.kind !== 'ground' || p.motion.height > deckLevel(ramps, p.x, p.z) + 0.04))
    ) {
      this.step = { x: p.x, z: p.z };
      return;
    }
    const dx = p.x - this.step.x,
      dz = p.z - this.step.z;
    if (hypot(dx, dz) < 0.61) return;
    this.step = { x: p.x, z: p.z };
    this.left ^= 1;
    const side = this.left ? 0.115 : -0.115,
      yaw = atan2(dx, dz);
    const x = p.x + cos(yaw) * side,
      z = p.z - sin(yaw) * side;
    // Use the actual landing frame. Even the left and right boots dry independently.
    const wet = host.some((e) => {
      if (e.hp > 0 || (e.lift ?? 0) > deckLevel(ramps, e.x, e.z) + 0.1) return false;
      const age = e.age - Hostiles.groundAt(e.kind, e.id);
      return (
        age >= 0 &&
        age < dryTime &&
        hypot(e.x - x, e.z - z) < (e.kind === 'skitter' ? 0.34 : 0.55) * min(1, 0.1 + age * 1.5)
      );
    });
    if (wet) this.boots[this.left] = 0;
    const strength = this.boots[this.left]!;
    if (strength >= 3) return;
    this.prints.push({ x, z, strength, direction: (Math.round((yaw * 4) / pi) + 8) % 8, born: t });
    this.boots[this.left] = strength + 1;
  }
}

export function stain(before: Particle[], now: Particle[], s: Sample, clear: boolean) {
  const field = (!clear && deposits.get(before)) || new Trauma();
  field.advance(s);
  deposits.set(now, field);
}
