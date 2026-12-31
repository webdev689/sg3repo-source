// Local Blood v2 presentation follows mission ticks, even across frames the GPU does not present.
// Its floor and actor bindings live exactly as long as this run's sparks.
import { deckAt } from './deckContact.ts';
import { field as terrain } from './frame.ts';
import { boots, inOpen, shrikeBase, shrikeFloor, standing } from './level.ts';
import type { FlickerState, MissionEnemy } from '../../rules/enemies.ts';
import type { MissionState } from '../../rules/mission.ts';
import { Hostiles } from '../hostiles/hostiles.ts';
import type { Particle, Run, Spot, Trace } from '../run.ts';
import { handsOf } from '../squad.ts';
import { atan2, clamp, cos, hypot, max, min, pi, sin } from './shared.ts';

type Sample = Pick<MissionState, 'p' | 'host' | 't' | 'trace' | 'frag' | 'support'> &
  Partial<Pick<MissionState, 'ramps' | 'marks' | 'squad'>> & { craters?: Readonly<Run['craters']> };
export type Deposit = Spot & {
  deck?: number | undefined;
  /** Sample the ground below an overhead deck even after the actor is gone. */
  beneath?: number | undefined;
  /** A free-flying wound transfers blood to the first floor or roof below. */
  airborne?: boolean | undefined;
};
export type Cut = Deposit & {
  born: number;
  yaw: number;
  side: number;
  height: number;
  width: number;
  lift: number;
  tier: number;
  baked?: boolean;
};
type Pool = Deposit & { born: number; yaw: number; variant: number };
type Wound = { next: number; pressure: number; latest: Cut; hp: number; sites: Cut[] };
type Boot = Deposit & { born: number; direction: number; strength: number };
const deposits = new WeakMap<Particle[], Trauma>();
export const surfaceFor = (fx: Particle[]) => deposits.get(fx);
export const dryTime = 22;
/** How many bodies' wounds and pools are kept: more than a fight fells round one place. */
const BODIES = 256;

// First body or knee contact on each Deaths v2 strip. The impact starts at cel one.
// A follow-up can ground the body before that contact, but never before the hit.
const contact = {
  chest: 15,
  gut: 18,
  back: 14,
  neck: 18,
  head: 21,
  arm: 14,
  elbow: 15,
  leg: 14,
  knee: 21,
  cross: 10,
  blast: 9,
  gib: 9,
  reach: 12,
  crawl: 13,
  clutch: 27,
  sky: 9,
} as const satisfies Record<NonNullable<MissionEnemy['fall']>, number>;
// Frame 16 of V3's rupture or frame 20 of the intact fall, sampled at 20 Hz.
export function flickerGround(e: { flicker?: FlickerState }) {
  return e.flicker?.burst ? 0.8 : 1;
}
function landed(e: MissionEnemy) {
  if (e.flicker) return flickerGround(e);
  if (e.kind !== 'soldier') return Hostiles.groundAt(e.kind, e.id);
  return min((contact[e.fall ?? 'chest'] - 1) / 20, (e.finishAt ?? Infinity) + 0.25);
}

function angleOf(e: MissionEnemy, from: Spot) {
  return atan2(e.x - from.x, from.z - e.z);
}

function beneathBridge(e: MissionEnemy) {
  const lift = e.lift ?? 0;
  return e.shrike && terrain && terrain.height(e.x, e.z) > lift + 0.05 ? lift : undefined;
}

function releaseHeight(e: MissionEnemy, s: Sample, deck: number | undefined) {
  const lift = e.lift ?? 0;
  if (!e.shrike) return max(0, lift - (deck ?? standing(s.ramps, e.x, e.z)));
  const craters = s.craters ?? [];
  return max(0, shrikeBase(e, craters) - (deck ?? shrikeFloor(e, s.ramps, craters)));
}

// Assisted aim can land in padding outside the painted cel. Bring it back to the
// nearest region of the silhouette before placing a wound or ejecting a fragment.
function cutAt(e: MissionEnemy, s: Sample, shot: Trace | null): Cut {
  // A nearby round can still be on screen when the sword lands. Bind this
  // wound to the fighter who made the kill, including on a spectator.
  if (e.bladeCut) shot = null;
  const bug = e.kind === 'skitter',
    soldier = e.kind === 'soldier',
    boss = e.kind === 'bulwark',
    lift = e.lift ?? 0,
    deck = deckAt(terrain, e.x, e.z, lift, !!e.shrike),
    origin = e.shrike ? shrikeBase(e, s.craters ?? []) : soldier ? 0.018 + boots(e, s.craters ?? []) : lift,
    // Whichever commander's strike or Frag went off nearest.
    [blast = null] = handsOf(s)
      .flatMap(({ impact, frag }) =>
        impact?.slot === 3 && impact.age < 0.1 ? impact : frag && frag.age >= 1.48 ? frag : [],
      )
      .sort((a, b) => hypot(a.x - e.x, a.z - e.z) - hypot(b.x - e.x, b.z - e.z)),
    yaw = e.bladeCut ? (e.downYaw ?? angleOf(e, s.p)) : shot ? s.p.yaw : angleOf(e, blast ?? s.p),
    h = shot ? shot.y - origin : bug ? 0.37 : 1.06,
    height = boss && shot ? shot.y : bug ? clamp(h, 0.22, 0.55) : clamp(h, 0.26, soldier ? 1.81 : 1.47),
    lateral = shot ? cos(yaw) * (shot.x - e.x) + sin(yaw) * (shot.z - e.z) : 0,
    side =
      e.bladeCut === 'left'
        ? -1
        : e.bladeCut === 'right'
          ? 1
          : Math.abs(lateral) > 0.03
            ? Math.sign(lateral)
            : e.id & 1
              ? 1
              : -1,
    radius = bug ? 0.29 : height > (soldier ? 1.52 : 1.25) ? 0.07 : height < 0.72 ? 0.13 : 0.23,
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
    deck,
    beneath: beneathBridge(e),
    lift: releaseHeight(e, s, deck),
    // Deaths v2 already paints one lethal spray. Transfer only its flat spatter
    // here so the ground keeps the stain after the body falls out of view.
    baked: soldier && e.hp <= 0,
    airborne: !!e.shrike,
    tier: e.hp <= 0 ? (shot && shot.kind !== 'Gatling' ? 2 : 3) : e.hp < e.full * 0.5 ? 1 : 0,
  };
}

type Mark = MissionState['marks'][number];
/** The authoritative mark outlives its actor. Keep its old height even after support vanishes. */
export function markDeck(mark: Mark) {
  return terrain && mark.level !== 0 ? terrain.height(mark.x, mark.z) + mark.level : undefined;
}

export class Trauma {
  readonly pools = new Map<number, Pool>();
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
      if (e.kind === 'nest' || e.t < 0 || e.hp >= e.full) continue;
      // The room retires old off-camera actors. Their first landing is a world
      // contact, independent of that roster and of later camera turns.
      if ((e.kind === 'soldier' || e.shrike) && e.hp <= 0 && !this.pools.has(e.id)) {
        // A Shrike can fall from any height. Start the pool on the room's
        // landing tick, never on a ground Skitterling's authored animation.
        const age = e.shrike
          ? e.shrike.phase === 'death' && e.shrike.progress >= 1 && !e.ordeal?.up
            ? 0
            : -1
          : e.age - landed(e);
        if (age >= 0) {
          this.pools.set(e.id, {
            x: e.x,
            z: e.z,
            deck: deckAt(terrain, e.x, e.z, e.lift ?? 0, !!e.shrike),
            beneath: beneathBridge(e),
            airborne: !!e.shrike,
            born: s.t - age,
            yaw: e.downYaw ?? s.p.yaw,
            variant: e.shrike ? 3 + (e.id & 1) : 5 + (e.id % 3),
          });
        }
      }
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
      // Soldier drips have room-owned trajectories. Keep the local impact scar and spray
      // without duplicating those drops on every rendering client.
      if (e.hp <= 0 || e.kind === 'bulwark' || e.kind === 'soldier' || s.t < w.next) continue;
      const a = w.latest,
        flow = w.pressure * (1 - (s.t - a.born) / dryTime);
      if (flow < 0.06) continue;
      const deck = deckAt(terrain, e.x, e.z, e.lift ?? 0, !!e.shrike);
      this.drips.push({
        ...a,
        x: e.x + cos(s.p.yaw) * a.width,
        z: e.z + sin(s.p.yaw) * a.width,
        deck,
        beneath: beneathBridge(e),
        lift: releaseHeight(e, s, deck),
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
    // A body still in the roster would lay its pool again, so the oldest of those that have left it go first.
    for (const kept of [this.pools, this.wounds]) {
      if (kept.size <= BODIES) continue;
      const here = new Set(s.host.map(({ id }) => id));
      for (const id of kept.keys()) if (kept.size > BODIES && !here.has(id)) kept.delete(id);
    }
  }

  private soles({ p, t, host, ramps = [], marks = [] }: Sample) {
    const deck = deckAt(terrain, p.x, p.z, p.motion?.height ?? 0);
    if (
      !this.step ||
      (p.motion && (p.motion.kind !== 'ground' || p.motion.height > (deck ?? standing(ramps, p.x, p.z)) + 0.04))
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
      if (
        e.kind === 'soldier' ||
        e.shrike ||
        e.kind === 'nest' ||
        e.hp > 0 ||
        Math.abs((e.lift ?? 0) - (deck ?? standing(ramps, e.x, e.z))) > 0.1
      )
        return false;
      const age = e.age - landed(e);
      return (
        age >= 0 &&
        age < dryTime &&
        hypot(e.x - x, e.z - z) < (e.kind === 'skitter' ? 0.34 : 0.55) * min(1, 0.1 + age * 1.5)
      );
    });
    const trail =
      deck === undefined &&
      marks.some(
        (m) =>
          m.type === 'seep' &&
          inOpen(m.z) &&
          t >= m.born &&
          t - m.born < dryTime &&
          hypot(m.x - x, m.z - z) < m.radius * 0.85,
      );
    let pooled = false;
    for (const pool of this.pools.values()) {
      if (pool.deck !== deck) continue;
      const age = t - pool.born;
      if (age >= 0 && age < dryTime && hypot(pool.x - x, pool.z - z) < 0.55 * min(1, 0.1 + age * 1.5)) {
        pooled = true;
        break;
      }
    }
    if (wet || trail || pooled) this.boots[this.left] = 0;
    const strength = this.boots[this.left]!;
    if (strength >= 3) return;
    this.prints.push({ x, z, deck, strength, direction: (Math.round((yaw * 4) / pi) + 8) % 8, born: t });
    this.boots[this.left] = strength + 1;
  }
}

export function stain(before: Particle[], now: Particle[], s: Sample, clear: boolean) {
  const field = (!clear && deposits.get(before)) || new Trauma();
  field.advance(s);
  deposits.set(now, field);
}
