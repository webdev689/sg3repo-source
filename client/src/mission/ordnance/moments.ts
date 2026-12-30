// What each thing a strike does leaves behind it for a while: bursts, burns, light, the shake of it and a white
// flash. The rules say what happened, where and to what; everything here only shows it.
import { FALL, PASS, cased } from './clock.ts';
import type { OrdnanceEvent, StrikeWork } from '../../rules/ordnance.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import type { Field } from '../scene/frame.ts';
import { BURST, drawBurst, GRENADE, SHELL } from './burst.ts';
import { Debris, type Floor } from './debris.ts';
import { lands } from '../operations/fallClock.ts';
import { drawDustfall, type Dustfall, DUSTFALL } from './dustfall.ts';
import { Flames } from './flames.ts';
import { aircraft, breechAt } from './jet.ts';
import {
  add,
  along,
  type Brush,
  clamp,
  cos,
  dot,
  exp,
  hypot,
  max,
  min,
  mul,
  norm,
  PI,
  rng,
  sin,
  STYLE,
  sub,
  UP,
  type V,
} from './kit.ts';
import { CLODS, drawLanding, LANDING, type Landing } from './landing.ts';
import type { Lamp } from './lamps.ts';
import { Marks } from './marks.ts';
import { enemyRound } from './observer.ts';
import { type Round, spout, struckOf } from './rounds.ts';
import { Ruts } from './ruts.ts';
import { Scars } from './scars.ts';

/** How the player has the picture set: kept steady, and how much of the shake they want. */
export interface Comfort {
  steady: boolean;
  shake: number;
}
interface Kick {
  power: number;
  born: number;
  seed: number;
  slow: boolean;
}
interface Blast {
  at: V;
  born: number;
  /** The bomb's own, which burns on longest, or how bright a shell's or a slug's is beside it. */
  bright: number | null;
}
/** A round on its way down from orbit, and the air a slug tore. */
export interface Falling {
  foot: V;
  born: number;
  seed: number;
  gun: number;
  rail: boolean;
  /** An enemy observer's. */
  theirs: boolean;
}

const chance = rng(40231);
const EMBER: V = [1, 0.72, 0.36];
/** How far round a shell and a slug the ground is thrown up, and how far their wave runs along it. */
const LIP = { shell: 5, slug: 2.45 } as const;
const WAVE = { shell: 18, slug: 10 } as const;
export const FLASH = 0.22;
export const WAKE = 2.6;

export class Moments {
  readonly debris: Debris;
  readonly flames: Flames;
  readonly scars: Scars;
  readonly marks = new Marks();
  readonly ruts: Ruts;
  readonly falling: Falling[] = [];
  readonly wakes: (Falling & { landed: number })[] = [];
  /** The scorch each bomb left. */
  scorch: { at: V; born: number }[] = [];
  blasts: Blast[] = [];
  shock: { at: V; born: number; fast: number; far: number; bright: number } | null = null;
  /** When each of the jet's guns last fired, left then right. */
  readonly glint: [number, number] = [-9, -9];
  /** How white the whole view is, and the warm white it is. */
  white = 0;
  /** The light one round makes as it lands. */
  private spark: [number, number, number, number] = [0, -99, 0, 0];
  private landings: Landing[] = [];
  /** Where grenades went off. */
  private bursts: { at: V; born: number; seed: number; size: number }[] = [];
  private rounds: Round[] = [];
  /** The buildings coming down, for their dust. */
  private falls: Dustfall[] = [];
  private kicks: Kick[] = [];
  /** Where each beam last melted the ground, and when, by its strike. */
  private readonly melted = new Map<number, readonly [x: number, z: number, when: number]>();
  private spat = 0;
  private readonly brush: Brush;
  private readonly layer: StrikeLayer;
  private readonly floor: Floor;
  field: Field | undefined;
  comfort: Comfort = { steady: false, shake: 1 };

  constructor(brush: Brush, floor: Floor) {
    this.brush = brush;
    this.layer = brush.layer;
    this.floor = floor;
    this.debris = new Debris(brush, floor);
    this.flames = new Flames(brush.layer);
    this.scars = new Scars(brush.layer);
    this.ruts = new Ruts(brush, floor);
  }
  reset(): void {
    this.debris.reset();
    this.flames.reset();
    this.scars.reset();
    this.marks.reset();
    this.ruts.reset();
    this.falling.length = this.wakes.length = 0;
    this.scorch = [];
    this.blasts = [];
    this.landings = [];
    this.bursts = [];
    this.rounds = [];
    this.falls = [];
    this.kicks = [];
    this.shock = null;
    this.white = this.spark[3] = 0;
    this.glint.fill(-9);
    this.melted.clear();
  }

  private far = (at: V) => hypot(...sub(at, this.layer.view.eye));
  kick(at: V, power: number, born: number, slow = false): void {
    const amp = power / (1 + (this.far(at) / 18) ** 1.5);
    if (amp > 0.016) this.kicks.push({ power: amp, born, seed: at[0] + 2.3 * at[2], slow });
  }

  /** Only a low pass reaches the ground. Scatter dirt at the terrain, never on the beacon's roof or over water. */
  flyby(work: StrikeWork, at: V, t: number): void {
    if (this.comfort.steady) return;
    const gap = at[1] - this.floor(at[0], at[2]);
    const power = clamp((55 - gap) / 30);
    if (!power) return;
    this.kick(at, (work.bomber ? 1.5 : 1.3) * power, t);
    if (!work.bomber || gap >= 40 || Math.abs(work.y - this.floor(work.x, work.z)) >= 1.5) return;
    const chance = rng(work.seed);
    const count = Math.round(5 * clamp((40 - gap) / 20));
    for (let i = 0; i < count; i++) {
      const x = work.x + (chance() - 0.5) * 14,
        z = work.z + (chance() - 0.5) * 14;
      const y = this.floor(x, z);
      if (y >= 0) this.debris.soil([x, y + 0.1, z], t);
    }
  }
  private flash(most: number, bright: number, steady: number): void {
    this.white = max(this.white, bright * (this.comfort.steady ? steady : 1) * most);
  }
  private wave(at: V, born: number, fast: number, far: number, bright: number): void {
    this.shock = { at, born, fast, far, bright };
  }

  /** Shows one thing that happened. `work` is the gun run it came from, if one is at work. */
  take(event: OrdnanceEvent, work: StrikeWork | undefined): void {
    const { what, born, size } = event;
    const at: V = [event.x, event.y, event.z];
    const way: V = [event.dx, event.dy, event.dz];
    switch (what) {
      case 'bomb':
        return this.bomb(at, born);
      case 'guns':
        return this.gunfire(at, way, born, work);
      case 'roundHit':
      case 'roundOff':
      case 'roundFlesh':
        return this.roundIn(event, at, way, work);
      case 'shell':
      case 'slug':
        this.falling.push({
          ...{ foot: at, born, seed: chance() * 40, gun: size },
          ...{ rail: what === 'slug', theirs: enemyRound(event) },
        });
        return;
      case 'shellHit':
      case 'slugHit':
        return this.shell(event, at, what === 'slugHit');
      case 'beamOn':
        this.wave(at, born, 26, 19.5, 0.8);
        this.kick(at, 1.9, born);
        this.kick(at, 0.7, born, true);
        for (let i = 0; i < 5; i++) this.debris.soil(add(at, [cos(i * 1.26) * 0.8, 0.05, sin(i * 1.26) * 0.8]), born);
        return;
      case 'beamOff':
        if (event.on === 'soil') this.scars.melt(at[0], at[2], 0.95, born, 3);
        return;
      case 'ash':
        this.flames.ash(at[0], at[1], at[2], size > 1.4, born, size * 0.8);
        return;
      case 'gore':
        for (let i = 0; i < (size > 1.4 ? 3 : 2); i++) {
          const push: V = [(chance() - 0.5) * 22, 0, (chance() - 0.5) * 22];
          this.debris.gore(add(at, [0, 0.5 + i * 0.5, 0]), push, born);
        }
        return;
      case 'splash': {
        // What the beam throws comes straight down; what a flamethrower does comes from the hand.
        const small = event.on === 'loose';
        this.flames.splash(at, way, small ? mul(UP, -1) : norm(sub(at, this.layer.view.eye)), size, born, small);
        return this.burnt(at, way, born);
      }
      case 'lob':
      case 'grenade':
        return this.lob(event, at, born, GRENADE, 1.35, 1.55);
      case 'tankShell':
        return this.lob(event, at, born, SHELL, 0.95, 2.2);
      case 'lobBounce':
        for (let i = 0; i < min(4, size * 0.6); i++) {
          const aside: V = [(chance() - 0.5) * 0.3, 0, (chance() - 0.5) * 0.3];
          this.debris.wisp(add(along(at, way, 0.05), aside), born, 0.07, true);
        }
        return;
      case 'ram':
        // What it drove through: a wall, or something of metal.
        this.debris.shatter(at, struckOf(event.on), born, chance() * 977);
        return;
      case 'bump':
        for (let i = 0; i < 3; i++) this.debris.splinter(at, mul(way, -1), way, 'metal', born, chance() * 977);
        this.debris.wisp(at, born, 0.09 + clamp(size / 30, 0, 0.12), true);
        return;
      case 'landed':
        // Four corners come down at once.
        for (const [x, z] of [
          [-1.2, -1.7],
          [1.2, -1.7],
          [-1.2, 1.7],
          [1.2, 1.7],
        ] as const)
          if (event.on === 'soil') this.debris.soil(add(at, [x, 0.05, z]), born);
          else this.debris.wisp(add(at, [x, 0.1, z]), born, 0.2, true);
        return;
      case 'crush':
        for (let i = 0; i < 2; i++) this.debris.gore(add(at, [0, 0.3 * i, 0]), mul(way, size), born);
        return;
      case 'mend':
        return this.ruts.weld(at, born);
      case 'torn':
      case 'collapse':
        return this.gives(at, born, size, what === 'collapse');
      case 'wrecked':
        this.debris.shatter(add(at, [0, size * 0.6, 0]), 'metal', born, chance() * 977, 2.1);
        for (let i = 0; i < 5; i++)
          this.debris.wisp(add(at, [chance() - 0.5, size * 0.7, chance() - 0.5]), born, 0.3, false);
        this.scars.char(at[0], at[2], 2.6, 0.8, 0.12, born, chance() * 9);
        this.kick(at, 0.5, born);
        return;
      case 'thud':
        if (size > 4) this.debris.soil(add(at, [0, 0.05, 0]), born);
    }
  }
  /** Fire on soil blackens it; on what stands on it, it leaves soot. */
  burnt(at: V, face: V, born: number): void {
    const seed = chance() * 9;
    if (face[1] > 0.4 && at[1] < this.floor(at[0], at[2]) + 0.15)
      this.scars.char(at[0], at[2], 0.5, 0.5, 0.2, born, seed);
    else this.marks.add({ at, face, size: 0.3, born, seed, pattern: STYLE.soot }, this.field);
  }

  private lob({ on }: OrdnanceEvent, at: V, born: number, size: number, kick: number, scorch: number): void {
    const seed = this.debris.next() * 1713 + Math.round(at[0] * 81 + at[2] * 201);
    this.bursts.push({ at, born, seed, size });
    this.debris.shatter(at, struckOf(on), born, seed, size);
    this.kick(at, kick, born);
    if (at[1] - this.floor(at[0], at[2]) < 1.4)
      this.scars.char(at[0], at[2], scorch, 0.72, this.comfort.steady ? 0.08 : 0.2, born, chance() * 9);
  }
  /** A building torn open, or coming all the way down. Its dust is as wide as the building was. */
  private gives(at: V, born: number, high: number, down: boolean): void {
    const wall = this.field?.solids.find(({ x, z }) => hypot(x - at[0], z - at[2]) < 0.05);
    const seed = this.debris.next() * 977 + 5;
    this.falls.push({ at, born, size: [wall?.w ?? 9, high, wall?.d ?? 9], yaw: wall?.yaw ?? 0, down, seed });
    if (this.falls.length > 6) this.falls.shift();
    const heavy = clamp(high / 26, 0.3, 1);
    this.kick(at, (down ? 1.5 : 0.8) * heavy, born, true);
    // It strikes the ground as its roof does.
    if (down) this.kick(at, 2.4 * heavy, born + lands(high), true);
  }
  /** The light each grenade makes as it goes off. */
  glints(time: number): Lamp[] {
    const most = this.comfort.steady ? 1.55 : 3.1;
    return this.bursts
      .filter(({ born }) => time - born < 0.7 && time >= born)
      .map(({ at, born }) => {
        const t = time - born;
        return [at[0], at[1] + 0.5, at[2], most * exp(-t * 5.5) * (t < 0.05 ? 0.6 + 8 * t : 1)];
      });
  }

  private bomb(at: V, born: number): void {
    this.blasts.push({ at: along(at, UP, 2.6), born, bright: null });
    this.flash(clamp(1.25 - this.far(at) / 70, 0.25, 1), 0.86, 0.35);
    this.scorch.push({ at, born });
    if (this.scorch.length > 6) this.scorch.shift();
    const seed = this.debris.next() * 977 + 5;
    this.landings.push({ at, born, size: 6, seed });
    this.debris.crown(at, born, 6, ...CLODS.bomb, seed);
    this.kick(at, 2.6, born);
    this.kick(at, 1.8, born, true);
  }

  private gunfire(at: V, way: V, born: number, work: StrikeWork | undefined): void {
    if (!work?.jet) return;
    const craft = aircraft(work.jet);
    const side = dot(sub(at, craft.at), craft.axes[0]) < 0 ? -1 : 1;
    this.glint[side < 0 ? 0 : 1] = born;
    if (((work.fired ?? 0) & 3) === 0) this.debris.puff(at, way, born);
    // Cases stream out behind the guns and lose the jet's speed on the way down.
    const [right, , nose] = craft.axes;
    const out = add(mul(nose, 11 + 6 * chance()), mul(right, side * (1.5 + 2 * chance())));
    const fall: V = [out[0], -1 - 2 * chance(), out[2]];
    this.debris.brass(add(breechAt(craft, side), [0, -0.3, 0]), fall, born, (lands) => {
      if (cased.length < 40) cased.push({ at: lands, whole: false });
    });
  }

  private roundIn({ what, on, born }: OrdnanceEvent, at: V, way: V, work: StrikeWork | undefined): void {
    const flesh = what === 'roundFlesh';
    const seed = this.debris.next() * 131 + 11;
    const struck = flesh ? 'flesh' : struckOf(on);
    // The rules give a round's own way only where it struck a body; elsewhere it came from the jet.
    const d = flesh ? way : work?.jet ? norm(sub(at, work.jet.at)) : mul(way, -1);
    const n = flesh ? mul(d, -1) : way;
    const flat = -dot(d, n);
    const loose = (): V => [chance() * 0.5 - 0.25, 0.12 + chance() * 0.3, chance() * 0.5 - 0.25];
    const off = what === 'roundOff' ? norm(add(add(d, mul(n, 2 * flat)), loose())) : undefined;
    this.rounds.push({ at, d, n, off, on: struck, born, seed });
    if (this.rounds.length > 160) this.rounds.shift();
    this.debris.splinter(at, d, n, struck, born, seed);
    this.spark = [...along(at, UP, 0.6), this.comfort.steady ? 0.5 : 1.9];
    this.kick(at, 0.17, born);
    if (struck === 'soil') this.scars.hole(at[0], at[2], ...unit(d), born, seed);
    else if (!flesh)
      this.marks.add(
        { at, face: n, size: 0.13 + 0.09 * chance(), born, seed: chance() * 9, pattern: STYLE.hole },
        this.field,
      );
  }

  private shell(event: OrdnanceEvent, at: V, rail: boolean): void {
    const { born } = event;
    const soil = event.on === 'soil';
    const lip = rail ? LIP.slug : LIP.shell;
    this.falling.splice(0, this.falling.length, ...this.falling.filter(({ foot }) => hypot(...sub(foot, at)) > 0.4));
    this.blasts.push({ at: along(at, UP, rail ? 1.4 : 2.4), born, bright: rail ? 0.5 : 0.85 });
    if (this.blasts.length > 3) this.blasts.shift();
    this.flash(clamp(1.15 - this.far(at) / (rail ? 34 : 52)), 0.62, 0.32);
    if (rail)
      this.wakes.push({ foot: at, born, landed: born, seed: chance() * 40, gun: 0, rail, theirs: enemyRound(event) });
    this.wave(at, born, 30, rail ? WAVE.slug : WAVE.shell, 0.7);
    const seed = this.debris.next() * 977 + 5;
    this.landings.push({ at, born, size: rail ? 3 : 6, seed });
    const [clods, trails] = rail ? CLODS.slug : CLODS.shell;
    this.debris.crown(at, born, rail ? 3 : 6, clods, trails, seed);
    this.kick(at, rail ? 1.6 : 2.3, born);
    this.kick(at, rail ? 0.8 : 1.5, born, true);
    if (!soil) return;
    // Burnt ground, in rays.
    const rays = rail ? 5 : 11;
    const { scars } = this;
    scars.char(at[0], at[2], lip * (rail ? 0.75 : 1.05), 0.95, rail ? 0.35 : 0.5, born, chance() * 9);
    for (let i = 0; i < rays; i++) {
      const a = (i * 2 * PI) / rays + chance() * 0.4;
      const long = lip * (1.1 + chance() * 0.9);
      for (let k = 1; k < 4; k++) {
        const out = long * (0.55 + k * 0.2);
        const [x, z] = [at[0] + cos(a) * out, at[2] + sin(a) * out];
        scars.char(x, z, lip * (0.2 - 0.045 * k), 0.8 - 0.12 * k, 0, born, a * 9 + k);
      }
    }
    if (rail) scars.melt(at[0], at[2], 1, born, 3);
  }

  /** The foot of the beam of a strike, for this frame: molten drops, and the ground running behind it. */
  burning(strike: number, at: V, solid: boolean, time: number, dt: number): void {
    // It spits by the sixtieth of a second, however long the frame.
    for (this.spat = min(this.spat + dt, 0.1); this.spat > 1 / 60; this.spat -= 1 / 60)
      this.flames.spit(at, time, 1 / 60);
    if (solid) return;
    const [x, z, when] = this.melted.get(strike) ?? [0, 0, -9];
    if (hypot(at[0] - x, at[2] - z) < 0.24 && time - when < 0.22) return;
    this.scars.melt(at[0], at[2], 0.72 + 0.1 * chance(), time, this.debris.next());
    this.melted.set(strike, [at[0], at[2], time]);
  }

  /** The lamps the great blasts and the last round make, brightest at once. */
  lamps(time: number): readonly (readonly [number, number, number, number])[] {
    this.blasts = this.blasts.filter(({ born, bright }) => time - born < (bright === null ? 6 : 5));
    const first = this.comfort.steady ? 5 : 8.5;
    const out = this.blasts.map(({ at, born, bright }) => {
      const t = time - born;
      const k = bright === null ? first * exp(-t * 8.5) + 1.9 * exp(-t * 1.05) : 0;
      return [...at, k || (bright ?? 0) * (first * exp(-t * 8.5) + 1.7 * exp(-t * 1.3))] as const;
    });
    return this.spark[3] > 0.02 ? [...out, this.spark] : out;
  }
  /** Lets the light and the shake of `dt` seconds pass. */
  pass(time: number, dt: number): void {
    this.white *= exp(-dt * (this.white > 0.5 ? 10.5 : 13.5));
    if (this.white < 0.01) this.white = 0;
    this.spark[3] = max(0, this.spark[3] - dt * 14);
    this.kicks = this.kicks.filter(({ born, slow }) => time - born < (slow ? 1.9 : 0.64));
    this.landings = this.landings.filter(({ born }) => time - born < LANDING);
    this.bursts = this.bursts.filter(({ born }) => time - born < BURST);
    this.rounds = this.rounds.filter(({ born }) => time - born < 6.5);
    this.falls = this.falls.filter(({ born }) => time - born < DUSTFALL);
    this.wakes.splice(0, this.wakes.length, ...this.wakes.filter(({ landed }) => time - landed < WAKE));
    this.falling.splice(0, this.falling.length, ...this.falling.filter(({ born }) => time - born < FALL + 0.4));
  }
  /** How far the view is thrown up and to the right, in radians. `beam` is where one burns. */
  sway(time: number, beam: V | undefined): readonly [number, number] {
    if (this.comfort.steady || !this.comfort.shake) return [0, 0];
    let [up, right] = [0, 0];
    if (beam) {
      const k = 0.0016 / (1 + (this.far(beam) / 14) ** 2);
      [up, right] = [k * sin(time * 47), k * sin(time * 39 + 1)];
    }
    for (const { power, born, seed, slow } of this.kicks) {
      const age = max(0, time - born);
      const g = power * exp(-(slow ? 2.3 : 6.8) * age) * (slow ? 0.45 : 1);
      up += g * (0.011 * cos((slow ? 21 : 44) * age) + 0.017 * sin((slow ? 13 : 27) * age));
      right += g * 0.012 * sin(seed + (slow ? 17 : 53) * age);
    }
    const { shake } = this.comfort;
    return [clamp(up, -0.045, 0.045) * shake, clamp(right, -0.028, 0.028) * shake];
  }

  /** Everything thrown up and still settling. */
  draw(time: number): void {
    const { brush, comfort } = this;
    this.marks.draw(brush, this.field, time, comfort.steady);
    this.ruts.draw(time);
    this.debris.draw(time);
    for (const e of this.landings) if (time >= e.born) drawLanding(brush, this.floor, e, time - e.born);
    for (const e of this.falls) if (time >= e.born) drawDustfall(brush, this.floor, e, time - e.born);
    for (const { at, born, seed, size } of this.bursts)
      if (time >= born) drawBurst(brush, this.floor, at, size, seed, time - born);
    for (const e of this.rounds) {
      const t = time - e.born;
      if (t < 0) continue;
      spout(brush, e, t, comfort.steady);
      if (!e.off || t > 0.55) continue;
      const { at: from, off } = e;
      const on = (u: number) => add(along(from, off, 74 * u * (1 - 0.5 * u)), [0, -7 * u * u, 0]);
      brush.ribbon(on(max(0, t - 0.05)), on(t), 0.02, 0.055, EMBER, 1.1 * (1 - t / 0.55));
    }
  }
  /** Whether a gun run's guns are firing at `age` of its call. */
  static firing = (work: StrikeWork): boolean => !!work.fired && work.age < PASS.opens + PASS.fires;
}

const unit = (d: V): [number, number] => {
  const long = hypot(d[0], d[2]) || 1;
  return [d[0] / long, d[2] / long];
};
