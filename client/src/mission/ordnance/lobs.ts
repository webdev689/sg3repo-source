// The Lobber's grenades, seen: each on its way with its thread of smoke, blinking once it counts down, and the brass a
// spent drum leaves. The rules fly them and say what each one did.
import { fragClock } from '../../platform/itemFacts.ts';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Debris } from './debris.ts';
import { type Craft, placed } from './jet.ts';
import { add, clamp, cos, heading, hypot, mul, norm, PI, rng, sin, sub, type V } from './kit.ts';
import type { Lamp } from './lamps.ts';

/** Rings along a turned part, how far along and how wide, from the back, and the two colours of the band after each. */
type Turned = readonly (readonly [along: number, wide: number, tint?: string, other?: string])[];
/** Nose last: a pale base, a dark body with its driving ring, an amber band and a copper dome. */
const [COPPER, BRIGHT, AMBER, DARK, SLATE, BRASS, PALE] = [
  '#b46a3a',
  '#e08a4c',
  '#d9942b',
  '#242e3d',
  '#3a485c',
  '#c39447',
  '#f3d288',
];
const GRENADE: Turned = [
  [-0.075, 0.046, BRASS, PALE],
  [-0.045, 0.046, BRASS, BRASS],
  [-0.045, 0.055, SLATE, DARK],
  [-0.028, 0.055, DARK, DARK],
  [-0.028, 0.049, DARK, SLATE],
  [0.028, 0.049, DARK, DARK],
  [0.028, 0.053, AMBER, DARK],
  [0.05, 0.053, AMBER, AMBER],
  [0.05, 0.049, COPPER, BRIGHT],
  [0.082, 0.041, BRIGHT, COPPER],
  [0.103, 0.022],
];
/** A rimmed foot, a straight wall, and an open, sooty mouth. */
const CASE: Turned = [
  [-0.055, 0.05, PALE, PALE],
  [-0.042, 0.05, '#8a5f22', '#8a5f22'],
  [-0.042, 0.043, BRASS, '#8a5f22'],
  [0.055, 0.043, PALE, PALE],
  [0.055, 0.036, '#2a1a12', '#2a1a12'],
  [-0.03, 0.036],
];
const SIDES = 8;

/** Draws one: `caps` close its first and its last ring, each with a point so far along and its colour. */
function turned(g: G, craft: Craft, rings: Turned, every: number, caps: readonly (readonly [number, string])[]): void {
  const p = placed(craft);
  const at = ([z, r]: Turned[number], j: number) =>
    p(r * cos(((j + 0.5) * 2 * PI) / SIDES), r * sin(((j + 0.5) * 2 * PI) / SIDES), z);
  for (const [k, ring] of rings.entries()) {
    const next = rings[k + 1];
    if (!next) break;
    for (let j = 0; j < SIDES; j++)
      g.quad(at(next, j), at(ring, j), at(ring, j + 1), at(next, j + 1), (j % every ? ring[3] : ring[2])!);
  }
  for (const [i, [z, tint]] of caps.entries()) {
    const ring = i ? rings.at(-1)! : rings[0]!;
    for (let j = 0; j < SIDES; j++) g.tri(p(0, 0, z), at(ring, i ? j : j + 1), at(ring, i ? j + 1 : j), tint);
  }
}

/** When, in a change of drum, the old one goes and the new one locks. */
const [SPILLS, LOCKS] = [1.12, 1.92];
/** How far apart a grenade leaves its smoke, before it has bounced and after. */
const [FLYING, BOUNCING] = [0.75, 0.3];
/** How long the muzzle lights what is before it. */
const FLASH = 0.09;
const chance = rng(6211);

export class Lobs {
  /** Where each grenade last left smoke. */
  private readonly trails = new Map<number, V>();
  private act = 0;
  private rounds = 0;
  private readonly debris: Debris;

  constructor(debris: Debris) {
    this.debris = debris;
  }
  reset(): void {
    this.trails.clear();
    this.act = 0;
  }

  /** The grenades and the cases of this frame. `rang` hears where a case lands, `locked` that a new drum is in. */
  draw(g: G, run: Run, steady: boolean, rang: (at: V) => void, locked: () => void): void {
    const flying = run.lobs ?? [];
    for (const id of this.trails.keys()) if (!flying.some(([one]) => one === id)) this.trails.delete(id);
    for (const [id = 0, x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, born = 0, turn = 0, fuse = -1] of flying) {
      const at: V = [x, y, z];
      const bounced = fuse >= 0;
      const fast = hypot(vx, vy, vz);
      // It flies nose first, and turns end over end once it has bounced.
      const a = id * 2.4;
      const nose: V = !bounced
        ? norm([vx, vy, vz])
        : fast
          ? [cos(a) * cos(turn), sin(turn), sin(a) * cos(turn)]
          : [cos(a), 0, sin(a)];
      turned(g, { at, axes: heading(nose, bounced ? 0 : turn) }, GRENADE, 2, [
        [-0.075, PALE],
        [0.112, BRIGHT],
      ]);
      const last = this.trails.get(id);
      const old = run.t - born > 0.05;
      if (!last || (fast && old && hypot(...sub(at, last)) > (bounced ? BOUNCING : FLYING))) {
        this.trails.set(id, at);
        if (old) this.debris.wisp(at, run.t, bounced ? 0.035 : 0.055);
      }
      // One that counts down shows it, faster and faster.
      const beat = 0.09 + 0.24 * clamp(fuse / fragClock.fuse);
      if (bounced && (steady || fuse % beat < beat * 0.45))
        this.debris.flare(at, steady ? 0.11 : 0.17, steady ? 0.45 : 0.9);
    }
    this.drum(run, rang, locked);
    for (const craft of this.debris.cases())
      turned(g, craft, CASE, 3, [
        [-0.055, BRASS],
        [-0.03, '#2a1a12'],
      ]);
  }

  /** The empty cases tip out of the old drum as it goes. */
  private drum(run: Run, rang: (at: V) => void, locked: () => void): void {
    const { p, t } = run;
    const act = run.gun === 'Lobber' && run.action === 'reload' ? run.act : 0;
    const passed = (when: number) => this.act < when && act >= when;
    if (passed(SPILLS)) {
      const [ahead, side]: [V, V] = [
        [sin(p.yaw), 0, -cos(p.yaw)],
        [cos(p.yaw), 0, sin(p.yaw)],
      ];
      for (let i = this.rounds; i < 6; i++) {
        const out = add(mul(ahead, 0.5 + 0.15 * chance()), mul(side, -0.3 + 0.12 * chance()));
        const from = add([p.x, p.y - 0.55, p.z], out);
        const v = add(mul(side, -0.9 - chance()), mul(ahead, 0.6 * chance()));
        this.debris.brass(from, [v[0], 0.4 + chance(), v[2]], t, rang, true);
      }
    }
    if (passed(LOCKS)) locked();
    this.act = act;
    if (act < SPILLS) this.rounds = run.ammo.Lobber ?? 6;
  }

  /** The light of a shot just fired, a little way out from the muzzle. */
  static flash({ gun, action, act, p }: Run, steady: boolean): Lamp | undefined {
    if (gun !== 'Lobber' || action !== 'fire' || act >= FLASH || steady) return;
    const flat = 1.8 * cos(p.pitch);
    const at: V = [p.x + flat * sin(p.yaw), p.y + 1.8 * sin(p.pitch), p.z - flat * cos(p.yaw)];
    return [...at, 0.75 * (1 - act / FLASH)];
  }
}
