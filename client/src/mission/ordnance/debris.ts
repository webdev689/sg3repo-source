// What a strike breaks and throws: chips that tumble, land and lie, the smoke they trail, brass from the guns, and the
// bursts of soil and flesh. Everything here is for the eye alone; the rules own the harm and the crater.
import type { Craft } from './jet.ts';
import type { Struck } from './rounds.ts';
import {
  add,
  along,
  type Brush,
  ceil,
  clamp,
  cos,
  exp,
  heading,
  hypot,
  mul,
  norm,
  PI,
  rng,
  sin,
  sqrt,
  STYLE,
  TONE,
  type V,
} from './kit.ts';

interface Chip {
  p: V;
  v: [number, number, number];
  tint: V;
  time: number;
  born: number;
  life: number;
  spin: number;
  yaw: number;
  tip: number;
  size: number;
  ratio: number;
  bounced: number;
  /** 0 plain, 1 flesh, 2 metal, 3 stone. */
  kind: number;
  id: number;
  trail: [number, number, number, number][] | null;
  ring?: ((at: V) => void) | undefined;
  /** A grenade's case, which is drawn as one and not as a chip. */
  whole?: boolean | undefined;
}
interface Burst {
  at: V;
  born: number;
  seed: number;
  size: number;
  /** Which way a body was flung, for a burst of flesh. */
  push?: V | undefined;
}
interface Puff {
  at: V;
  d: V;
  born: number;
  seed: number;
}
/** A thread of smoke behind a grenade, or the dust it knocks up. */
interface Wisp {
  at: V;
  born: number;
  size: number;
  dust: boolean;
  seed: number;
}

/** How high the ground stands at a place. */
export type Floor = (x: number, z: number) => number;

const { smoke, soot, vapor, ochre, dirt, sand, rock, coal, gold, orange, ember, ruby, blood, white } = TONE;
const pick = (at: number, first: V, second: V) => (at < 0.5 ? first : second);

export class Debris {
  private chips: Chip[] = [];
  private bursts: Burst[] = [];
  private puffs: Puff[] = [];
  private wisps: Wisp[] = [];
  private flares: [V, number, number][] = [];
  private sequence = 0;
  private readonly brush: Brush;
  private readonly floor: Floor;

  constructor(brush: Brush, floor: Floor) {
    this.brush = brush;
    this.floor = floor;
  }
  reset(): void {
    [this.chips, this.bursts, this.puffs, this.flares, this.wisps] = [[], [], [], [], []];
  }

  /** The next seed: every burst and round has one of its own. */
  next(): number {
    return ++this.sequence;
  }
  private keep(chip: Omit<Chip, 'time' | 'bounced'>): void {
    this.chips.push({ ...chip, time: chip.born, bounced: 0 });
  }
  private trim(most: number): void {
    if (this.chips.length > most) this.chips.splice(0, this.chips.length - most);
  }

  /** What a grenade tears off what it bursts on, or anything else as hard. The first of it trails smoke. */
  shatter(at: V, on: Struck, now: number, seed: number, size = 1.5): void {
    const rand = rng(seed);
    const [first, second, most] =
      on === 'metal' ? [soot, smoke, 0.5] : on === 'stone' ? [smoke, rock, 0.4] : [dirt, sand, 0.55];
    for (let j = 0; j < (size > 2 ? 49 : 34); j++) {
      const a = (j + rand() * 0.66) * 2.39996;
      const radius = rand() * 0.26;
      const trail = j < 10;
      const p = add(at, [cos(a) * radius, rand() * 0.36 + 0.04, sin(a) * radius]);
      const out = trail ? 3.8 + rand() * 6.7 : (1.26 + rand() * 3.28) * size * 0.87;
      const up = trail ? 3.3 + rand() * 5.44 : 1.63 + rand() * 5.33;
      const tone = rand() < most ? first : second;
      this.keep({
        p,
        v: [out * cos(a), up * sqrt(size), out * sin(a)],
        size: trail ? 0.145 + rand() * 0.13 : (0.037 + rand() * 0.122) * size * 0.87,
        tint: mul(tone, 0.67 + rand() * 0.77),
        born: now,
        life: 16,
        spin: (rand() - 0.5) * 27,
        yaw: rand() * PI * 2,
        tip: a,
        ratio: on === 'metal' ? 0.37 : 0.67,
        kind: 0,
        id: j + seed,
        trail: trail ? [] : null,
      });
    }
    this.trim(900);
  }

  /** Soil and dust jumping where something heavy landed or a jet passed. */
  soil(at: V, now: number): void {
    this.throw(at, now, 0.84, 9, undefined);
  }
  /** A body bursting, flung along `push`. */
  gore(at: V, push: V, now: number): void {
    const size = 0.26 + clamp(hypot(...push) / 20) * 0.61;
    this.throw(at, now, size, ceil(size * 13), push);
  }
  private throw(at: V, born: number, size: number, count: number, push: V | undefined): void {
    const seed = this.next() * 1713 + Math.round(at[0] * 81 + at[2] * 201);
    this.bursts.push({ at, born, seed, size, push });
    if (this.bursts.length > 32) this.bursts.shift();
    const rand = rng(seed);
    const way = push ? norm(push) : ([0, 0, 0] as V);
    for (let j = 0; j < count; j++) {
      const a = (j + rand() * 0.66) * 2.39996;
      const radius = rand() * 0.26;
      const p = add(at, [cos(a) * radius, rand() * 0.36 + 0.04, sin(a) * radius]);
      const out = (1.26 + rand() * 3.28) * size * 0.87;
      const v: [number, number, number] = [out * cos(a), (1.63 + rand() * 5.33) * sqrt(size), out * sin(a)];
      if (push) {
        const forward = -0.13 * rand();
        const side = (j % 2 ? 1 : -1) * (2.8 + 3.6 * rand() + clamp(hypot(...push) / 20) * 3.64) * 0.45;
        v[0] = v[0] * 0.54 + push[0] * forward + way[2] * side;
        v[2] = v[2] * 0.54 + push[2] * forward - way[0] * side;
        v[1] *= 0.93;
      }
      const tone = push ? pick(rand(), ruby, blood) : pick(rand() * 0.91, dirt, sand);
      this.keep({
        p,
        v,
        tint: mul(tone, 0.67 + rand() * 0.77),
        born,
        life: 16,
        spin: (rand() - 0.5) * 27,
        yaw: rand() * PI * 2,
        tip: a,
        size: (0.037 + rand() * 0.122) * size * 0.87,
        ratio: push ? 0.28 : 0.67,
        kind: push ? 1 : 0,
        id: j + seed,
        trail: null,
      });
    }
    this.trim(900);
  }

  /** The soil a great round throws: clods that go up steeply, trailing smoke, and rain back over the whole ring. */
  crown(at: V, now: number, size: number, count: number, trails: number, seed: number): void {
    const rand = rng(seed);
    const scale = size / 6;
    for (let j = 0; j < count; j++) {
      const a = (j + rand() * 0.66) * 2.39996;
      const radius = rand() * 0.26 + rand() * 3 * scale;
      const trail = j < trails;
      const up = trail ? 11 + rand() * 11 : 5 + rand() * 17;
      const out = trail ? 3 + rand() * 9 : 1.5 + rand() * 12;
      const tone = rand();
      this.keep({
        p: add(at, [cos(a) * radius, rand() * 0.36 + 0.04, sin(a) * radius]),
        v: [cos(a) * out * sqrt(scale), up * sqrt(scale), sin(a) * out * sqrt(scale)],
        tint: mul(tone < 0.3 ? rock : tone < 0.68 ? dirt : sand, 0.67 + rand() * 0.77),
        born: now,
        life: 16,
        spin: (rand() - 0.5) * 27,
        yaw: rand() * PI * 2,
        tip: a,
        size: (trail ? 0.12 + rand() * 0.15 : 0.045 + rand() ** 3 * 0.17) * sqrt(scale),
        ratio: 0.67,
        kind: 0,
        id: j + seed,
        trail: trail ? [] : null,
      });
    }
    this.trim(900);
  }

  /** The chips one round knocks loose from what it struck. */
  splinter(at: V, d: V, n: V, on: Struck, now: number, seed: number): void {
    const r = rng(seed);
    const count = on === 'soil' ? 4 : on === 'flesh' ? 2 : 3;
    for (let j = 0; j < count; j++) {
      const a = r() * 2 * PI;
      const out = 0.8 + 2.6 * r();
      const up = 2 + 4.6 * r();
      const v =
        on === 'soil'
          ? ([cos(a) * out + d[0] * 1.6, up, sin(a) * out + d[2] * 1.6] as V)
          : add(mul(n, 1.5 + 3 * r()), [cos(a) * out, 0.6 + up * 0.5, sin(a) * out]);
      const tone =
        on === 'flesh'
          ? pick(r(), ruby, blood)
          : on === 'metal'
            ? pick(r(), soot, smoke)
            : on === 'stone'
              ? rock
              : pick(r() * 0.91, dirt, sand);
      this.keep({
        p: along(at, n, 0.12),
        v: [...v],
        tint: mul(tone, 0.7 + r() * 0.7),
        born: now,
        life: 9,
        spin: (r() - 0.5) * 27,
        yaw: r() * 6,
        tip: a,
        size: 0.03 + 0.07 * r() ** 2,
        ratio: 0.6,
        kind: on === 'flesh' ? 1 : on === 'metal' ? 2 : 3,
        id: seed + j,
        trail: null,
      });
    }
    this.trim(900);
  }

  /** An empty case out of a gun. It falls a long way, and `ring` hears where it lands. */
  brass(p: V, v: V, now: number, ring?: (at: V) => void, whole = false): void {
    const id = this.next();
    const r = rng(id * 37);
    this.keep({
      p,
      v: [...v],
      tint: [0.93, 0.66, 0.25],
      born: now,
      life: 15,
      spin: 14 + r() * 22,
      yaw: r() * 6,
      tip: r() * 6,
      size: 0.085,
      ratio: whole ? 0.86 : 0.36,
      kind: 2,
      id,
      trail: null,
      ring,
      whole,
    });
  }

  /** The grenades' cases, where each has got to. */
  cases(): Craft[] {
    return this.chips
      .filter(({ whole }) => whole)
      .map(({ p, yaw, tip, bounced }) => {
        const t = bounced < 2 ? tip : 0;
        return { at: p, axes: heading([cos(yaw) * cos(t), sin(t), sin(yaw) * cos(t)]) };
      });
  }
  wisp(at: V, now: number, size: number, dust = false): void {
    this.wisps.push({ at, born: now, size, dust, seed: this.next() % 37 });
    if (this.wisps.length > 420) this.wisps.shift();
  }
  /** Powder smoke, left hanging where the gun was. */
  puff(at: V, d: V, now: number): void {
    this.puffs.push({ at, d, born: now, seed: this.next() * 811 + 7 });
  }
  /** The light of a muzzle, for this frame alone. */
  flare(at: V, size: number, a: number): void {
    this.flares.push([at, size, a]);
  }

  draw(time: number): void {
    this.fragments(time);
    this.bursts = this.bursts.filter((e) => time - e.born < 1.55);
    for (const e of this.bursts) {
      if (time < e.born) continue;
      if (e.push) this.spray(e, e.push, time - e.born);
      else this.billow(e, time - e.born);
    }
    this.puffs = this.puffs.filter((e) => time - e.born < 1.9);
    for (const { at, d, born, seed } of this.puffs) {
      const t = time - born;
      const w = 0.4 + t * 1.15;
      const gone = 1 - exp(-t * 3);
      const q = add(at, [d[0] * 3 * gone + t * 0.5, d[1] * 2 * gone + 0.25 * t, d[2] * 3 * gone]);
      this.brush.haze(q, w, w * 0.8, vapor, 0.3 * clamp(1 - t / 1.9), (seed % 29) + t * 0.3, 0.5 * clamp(1 - t * 9));
    }
    for (const [at, size, a] of this.flares) {
      this.brush.glow(at, size * 2.4, orange, 0.8 * a);
      this.brush.glow(at, size, gold, a);
      this.brush.haze(at, size * 0.4, size * 0.4, white, a, (time * 31) % 29, 1.7, STYLE.fire);
    }
    this.flares = [];
    // It widens, drifts and is gone within a second.
    this.wisps = this.wisps.filter((e) => time - e.born < (e.dust ? 0.8 : 1.1));
    for (const { at, born, size, dust, seed } of this.wisps) {
      const t = time - born;
      const [w, life] = [size * (1 + t * (dust ? 5 : 4.2)), dust ? 0.8 : 1.1];
      const q = add(at, [t * 0.35, t * (dust ? 0.5 : 0.22), t * 0.1]);
      const alpha = (dust ? 0.5 : 0.42) * (1 - t / life) ** 1.3;
      this.brush.haze(q, w, w * 0.9, dust ? ochre : vapor, alpha, seed + t * 0.8);
    }
    this.trails(time);
  }

  /** Each chip where it has got to, in steps short enough to land it. */
  private fragments(time: number): void {
    this.chips = this.chips.filter((c) => time - c.born < c.life);
    for (const c of this.chips) {
      let left = Math.min(1.4, time - c.time);
      if (left < 0) continue;
      const half = c.size * c.ratio * 0.62;
      c.time = time;
      // A second crater under a chip that has settled lets it fall again.
      if (c.bounced >= 2 && c.p[1] - half - this.floor(c.p[0], c.p[2]) > 0.09) c.bounced = 0;
      while (left > 0 && c.bounced < 2) {
        const dt = Math.min(left, c.trail ? 0.032 : 0.046);
        if (c.trail && !c.bounced && time - left - c.born < 1.37) {
          const last = c.trail.at(-1);
          if (!last || time - left - last[3] >= 0.027) {
            c.trail.push([...c.p, time - left]);
            if (c.trail.length > 16) c.trail.shift();
          }
        }
        left -= dt;
        c.yaw += c.spin * dt;
        c.tip += c.spin * 0.45 * dt;
        const [x, high, z] = along(c.p, c.v, dt);
        let y = high - 7 * dt * dt;
        c.v[1] -= 14 * dt;
        const ground = this.floor(x, z);
        if (c.v[1] < 0 && y < ground + half) {
          y = ground + half;
          c.bounced++;
          c.ring?.(c.p);
          c.ring = undefined;
          c.v = [c.v[0] * 0.4, c.v[1] * -0.26, c.v[2] * 0.4];
          c.spin *= 0.5;
          if (c.v[1] < 0.72) c.bounced = 2;
        }
        c.p = [x, y, z];
      }
      if (c.whole || this.brush.depth(c.p) < 0.08) continue;
      const size = c.size * clamp((c.life - time + c.born) * (c.life < 16 ? 5 : 0.31));
      const t = c.bounced < 2 ? c.tip : 0;
      const [x, z] = [cos(c.yaw), sin(c.yaw)];
      const sliver = c.kind === 1 || c.kind === 2;
      this.brush.shard(
        c.p,
        mul([x * cos(t), sin(t), z * cos(t)], size * (sliver ? 1.75 : 1.36)),
        mul([-x * sin(t), cos(t), -z * sin(t)], size * c.ratio),
        c.tint,
        c.kind,
        size * (sliver ? 0.42 : 0.86),
      );
    }
  }

  /** Follows where each chip really went. A trail rolls away on the wind and ends on the first bounce. */
  private trails(time: number): void {
    for (const c of this.chips) {
      if (!c.trail) continue;
      const t = time - c.born;
      if (t > 1.93) c.trail = null;
      if (t < 0 || !c.trail) continue;
      for (const q of c.trail) {
        const age = time - q[3];
        if (age > 0.48 || age < 0) continue;
        const wind = age * (0.45 + 0.38 * sin(c.id + q[3] * 4));
        const w = c.size * (0.66 + age * 3.75);
        const fade = clamp(1 - age / 0.48) * clamp((1.66 - t) * 1.52);
        const lit = 0.25 * clamp((0.24 - age) * 7) * clamp(1 - t);
        this.brush.haze(
          [q[0] + wind, q[1] + age * 0.48, q[2] + wind * 0.22],
          w,
          w * 1.18,
          coal,
          0.83 * fade,
          (c.id % 29) + q[3] * 11,
          lit,
        );
      }
      if (c.bounced || t >= 0.81) continue;
      const hot = clamp(1.35 - t * 1.73);
      this.brush.glow(c.p, c.size * 2.45, orange, 0.8 * hot);
      this.brush.streak(along(c.p, c.v, -0.042), c.p, 0.043, hot, STYLE.streak, 0, 0.87, gold);
    }
  }

  /** Dust that jumps, drifts and settles. */
  private billow({ at, seed, size }: Burst, t: number): void {
    if (t >= 0.76) return;
    const c = add(at, [0, 0.12, 0]);
    const rand = rng(seed * 19 + 9);
    const [fade, grow] = [1 - t / 0.76, 1 - exp(-t * 7.6)];
    for (let i = 0; i < 10; i++) {
      const theta = i * 2.4 + 0.61 * rand();
      const out = size * (0.14 + 0.89 * rand()) * grow;
      const lift = size * (0.16 + 1.62 * rand()) * grow;
      const q = add(c, [out * cos(theta) + t * 0.55, lift + t * (0.21 + 0.46 * rand()), out * sin(theta)]);
      const w = size * (0.23 + 0.52 * rand()) * (0.56 + grow);
      const tone = i % 3 === 0 ? sand : i % 3 === 1 ? dirt : rock;
      this.brush.haze(q, w, w * (0.81 + 0.39 * rand()), tone, fade * 0.39, rand() * 36 + t * 0.62);
    }
  }

  /** Flesh flung open: a red mist along the blow, and drops that fly past it. */
  private spray({ at, seed, size }: Burst, push: V, t: number): void {
    const rand = rng(seed ^ 3157);
    const speed = hypot(...push);
    const forward = norm(push);
    const side: V = [forward[2], 0, -forward[0]];
    const grow = 1 - exp(-t * 6.2);
    const visible = clamp((this.brush.depth(at) - 0.44) * 0.77);
    for (let i = 0; i < 5; i++) {
      const out = (i % 2 ? 1 : -1) * (0.27 + 0.72 * rand()) * size * (0.16 + grow * 2.71);
      const q = add(along(along(at, forward, -0.47 * grow), side, out), [
        0,
        size * (rand() * 1.04 * grow + 0.15) + t * 0.22,
        0,
      ]);
      const life = (0.46 + rand() * 0.78) * 0.67;
      const w = (0.18 + 0.39 * rand()) * size * (0.49 + grow);
      const a = 0.47 * clamp(1 - t / life) * visible;
      this.brush.haze(q, w * 1.31, w * 0.89, i % 2 ? blood : ruby, a, rand() * 31 + 0.55 * t);
    }
    if (t > 0.43) return;
    for (let i = 0; i < 16; i++) {
      const on = -0.21 * rand();
      const fling = (i % 2 ? 1 : -1) * (0.28 + rand() * 0.72) * (2.38 + speed * 0.42);
      const flat = along(mul(push, on), side, fling);
      const vel: V = [flat[0], -0.91 + rand() * (2.07 + 2.93 * size), flat[2]];
      const life = 0.08 + rand() * 0.34;
      if (t >= life) continue;
      const path = (u: number) => add(along(at, vel, u), [0, -7.55 * u * u, 0]);
      const tip = path(t + 0.011);
      const alpha = clamp(1.4 * (1 - t / life)) * clamp((this.brush.depth(tip) - 0.38) * 1.4);
      this.brush.streak(path(Math.max(0, t - 0.027)), tip, 0.013, alpha, STYLE.streak, 0, 0.94, ember);
      if (i % 5 === 1 && alpha > 0.06) this.brush.glow(tip, 0.095, ember, alpha * 0.69);
    }
  }
}
