// What a called vehicle leaves where it drives: the marks of its tyres or its belts, the dust and gravel they throw,
// and the smoke and short circuits of a side its driver has bent. As much of it is there however fast frames come.
import { MASTIFF_PLANTED, type VehicleState } from '../../rules/vehicles.ts';
import { mastiffPace, mastiffStep } from '../mount.ts';
import { mastiffFoot } from '../vehicles/mastiffRig.ts';
import { gauge, SCALE } from '../field/meerkatGauge.ts';
import { beltEnd, meerkatBelt } from '../field/meerkatMotion.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import type { Floor } from './debris.ts';
import {
  abs,
  add,
  along,
  type Brush,
  clamp,
  cos,
  exp,
  floor,
  hypot,
  max,
  min,
  PI,
  rng,
  sin,
  STYLE,
  TONE,
} from './kit.ts';
import type { V } from './kit.ts';

/** A mark, as long as its half is twice, and how far its wheel had run at its middle. */
interface Mark {
  at: V;
  side: V;
  half: V;
  born: number;
  run: number;
  /** Half its length along the wheel's way; below nothing on hard ground. */
  long: number;
  alpha: number;
  belt: boolean;
}
interface Plume {
  at: V;
  way: V;
  tint: V;
  born: number;
  life: number;
  radius: number;
  alpha: number;
  seed: number;
  /** Thrown back by the wheel, and not raised beside it. */
  roost: boolean;
}
type Fume = Omit<Plume, 'roost'>;
interface Arc {
  at: V;
  way: V;
  born: number;
  seed: number;
  weld: boolean;
}
interface Grain {
  at: V;
  way: V;
  born: number;
  size: number;
  yaw: number;
  tint: V;
}
type Print = readonly [x: number, y: number, z: number, run: number, wheel: number];
interface Trail {
  prints: (Print | null)[];
  last: number;
  step?: number;
  impact?: number;
  /** When each side may next smoke, and next spark. */
  vents: number[];
  arcs: number[];
}

/** How long a mark stays and how many there are, metres past which none is drawn, and how far apart they are laid. */
const [STAYS, MOST, SEEN, STEP] = [16, 360, 46, 0.31];
/** How far from the middle its end wheels run, across and ahead, and half the width of the mark each leaves. */
const GAUGE = {
  panther: { out: 1.12, ends: 1.7, wide: 0.221, belt: false },
  meerkat: { out: gauge.track * SCALE, ends: gauge.stations[0] * SCALE, wide: 0.17 * SCALE, belt: true },
} as const;
/** How bent a side is before it smokes, and where it does: beside the hull, over the nose or over the tail. */
const BENT = 0.62;
const SMOKES = {
  mastiff: [1.17, 3.48, 0.28, 0.91],
  panther: [1.06, 1.1, 1, 2.1],
  meerkat: [1.02 * SCALE, 1.1 * SCALE, SCALE, 1.4 * SCALE],
} as const;
/** Ground rougher than this gives under a wheel. */
const LOOSE = 0.3;

const { dirt, sand, ochre, rock, ash, smoke, vapor, white } = TONE;
const RUBBER: V = [0.055, 0.048, 0.054];
const SOIL: V = [0.165, 0.089, 0.063];
const BLACK: V = [0.084, 0.082, 0.089];
const ICE: V = [0.45, 0.78, 1];

export class Ruts {
  private readonly trails = new Map<number, Trail>();
  private marks: Mark[] = [];
  private plumes: Plume[] = [];
  private fumes: Fume[] = [];
  private grains: Grain[] = [];
  private arcs: Arc[] = [];
  private readonly rand = rng(81173);
  private readonly brush: Brush;
  private readonly floor: Floor;

  constructor(brush: Brush, ground: Floor) {
    this.brush = brush;
    this.floor = ground;
  }
  reset(): void {
    this.trails.clear();
    [this.marks, this.plumes, this.fumes, this.grains, this.arcs] = [[], [], [], [], []];
  }

  /** The beads a repair throws. */
  weld(at: V, born: number): void {
    this.arcs.push({ at, way: [0, 0, 0], born, seed: floor(this.rand() * 46982), weld: true });
  }

  /** Start the landing plume at the first planted wheels, even on a diagonal landing.
   * One puff per axle end, at most four per hull. A track can touch on a middle station first. */
  land(car: VehicleState, at: V, born: number, speed: number, soil: boolean): void {
    if (car.frame === 'mastiff') return;
    const { out, ends, belt } = GAUGE[car.frame];
    const { down } = car.roam ?? {};
    const [c, s] = [cos(car.yaw), sin(car.yaw)];
    const force = clamp(speed / 10, 0.2, 1);
    for (const side of [-1, 1]) {
      let previous = -1;
      for (const front of [true, false]) {
        const wheel = belt ? beltEnd(down, side, front) : (front ? 0 : 2) + (side > 0 ? 1 : 0);
        if (wheel < 0 || wheel === previous || (down !== undefined && !(down & (1 << wheel)))) continue;
        previous = wheel;
        const along = belt ? gauge.stations[wheel >> 1]! * SCALE : front ? ends : -ends;
        const x = at[0] + c * out * side + s * along;
        const z = at[2] + s * out * side - c * along;
        const y = this.floor(x, z);
        if (abs(y - at[1]) > 2.2) continue;
        const outward = side * (0.9 + 2.7 * force);
        this.plumes.push({
          at: [x, y + 0.08, z],
          way: [c * outward + s * along * 0.45, 0.28 + force * 0.47, s * outward - c * along * 0.45],
          born,
          life: 0.44 + force * (soil ? 0.88 : 0.32),
          tint: soil ? sand : ash,
          radius: (belt ? 0.67 : 0.54) * (0.52 + force),
          alpha: (soil ? 0.61 : 0.28) * force,
          seed: this.rand() * 39,
          roost: true,
        });
        if (soil)
          this.grains.push({
            at: [x, y + 0.1, z],
            way: [c * outward, 0.75 + force * 2.3, s * outward],
            born,
            size: 0.032 + this.rand() * 0.024,
            yaw: this.rand() * PI,
            tint: rock,
          });
      }
    }
  }

  /** Lays what each vehicle left in the `dt` seconds up to `now`. */
  drive(cars: readonly VehicleState[], now: number, dt: number): void {
    for (const car of cars) {
      const { roam } = car;
      if (!roam || car.wrecked !== null || dt <= 0) continue;
      let trail = this.trails.get(car.id);
      if (!trail || now - trail.last > 0.21 || now < trail.last)
        this.trails.set(car.id, (trail = { prints: [], last: now, vents: [0, 0, 0, 0], arcs: [0, 0, 0, 0] }));
      trail.last = now;
      this.faults(car, trail, now);
      if (car.frame === 'mastiff') {
        const step = floor(mastiffStep(car));
        const impact = roam.impact ?? 0;
        if (car.running && roam.contact && !roam.windup) {
          // A landing replaces any regular footfall on that frame. The impulse lasts much longer than the stamp.
          if (impact > 0 && trail.impact === 0) {
            this.stamp(car, -1, now, impact);
            this.stamp(car, 1, now, impact);
          } else if ((roam.settle ?? 0) < MASTIFF_PLANTED && step > (trail.step ?? step))
            this.stamp(car, step % 2 ? 1 : -1, now);
        }
        trail.step = step;
        trail.impact = impact;
        continue;
      }
      const still = hypot(car.speed, car.slip) < 0.24 && abs(car.yawRate) < 0.12;
      if (roam.tumbles || roam.tipped || !roam.contact || still) trail.prints = [];
      else this.roll(car, GAUGE[car.frame], trail, now, dt);
    }
    // A despawned hull must not keep an ever-growing history or link its prints to a reused id.
    if (dt > 0) for (const [id, trail] of this.trails) if (trail.last !== now) this.trails.delete(id);
    if (this.marks.length > MOST) this.marks.splice(0, this.marks.length - MOST);
    if (this.plumes.length > 128) this.plumes.splice(0, this.plumes.length - 128);
    if (this.fumes.length > 48) this.fumes.splice(0, this.fumes.length - 48);
    if (this.grains.length > 200) this.grains.splice(0, this.grains.length - 200);
  }

  /** Each boot presses two separate cleated pads into soft ground. The dust starts at the same joint as the rig. */
  private stamp(car: VehicleState, side: number, now: number, impact = 0): void {
    const { rand } = this;
    const [x, z] = mastiffFoot(car, side);
    const y = this.floor(x, z);
    const [c, s] = [cos(car.yaw), sin(car.yaw)];
    const load = max(impact, mastiffPace(car));
    const loose = car.roam!.rough > LOOSE;
    if (loose) {
      for (const toe of [-1, 1]) {
        const [u, v] = [x + s * (0.12 + toe * 0.32), z - c * (0.12 + toe * 0.32)];
        const up = this.floor(u, v);
        const across = this.floor(u + c * 0.32, v + s * 0.32) - up;
        const along = this.floor(u + s * 0.26, v - c * 0.26) - up;
        if (max(abs(across), abs(along)) > 0.2) continue;
        this.marks.push({
          at: [u, up + 0.022, v],
          side: [c * 0.32, across, s * 0.32],
          half: [s * 0.26, along, -c * 0.26],
          born: now,
          run: toe * 0.32,
          long: 0.26,
          alpha: 0.42 + 0.23 * load,
          belt: true,
        });
      }
    }
    const puffs = loose ? 5 : 2;
    for (let i = 0; i < puffs; i++) {
      const angle = ((i + rand() * 0.45) * PI * 2) / puffs;
      const [dx, dz] = [cos(angle), sin(angle)];
      const at: V = [x + dx * 0.27, y + 0.075, z + dz * 0.27];
      const push = 0.62 + load * 0.64 + rand() * 0.36;
      this.plumes.push({
        at,
        way: [dx * push, 0.23 + 0.38 * rand(), dz * push],
        born: now,
        tint: loose ? sand : ash,
        life: 0.39 + 0.41 * rand(),
        radius: 0.23 + 0.21 * load,
        alpha: (loose ? 0.36 : 0.15) * (0.55 + 0.45 * load),
        roost: true,
        seed: rand() * 39,
      });
      if (loose)
        this.grains.push({
          at,
          way: [dx * push, 0.95 + rand() * 1.33, dz * push],
          born: now,
          size: 0.026 + rand() * 0.034,
          yaw: angle,
          tint: rand() < 0.6 ? rock : ash,
        });
    }
  }

  private roll(
    car: VehicleState,
    dimensions: (typeof GAUGE)[keyof typeof GAUGE],
    { prints }: Trail,
    now: number,
    dt: number,
  ): void {
    const { speed, slip, yaw, roam } = car;
    const { out, ends, wide, belt } = dimensions;
    const { rand } = this;
    const pace = hypot(speed, slip);
    const skidAtSpeed = clamp(max(car.skid, (abs(slip) - 1.12) * 0.29, car.braking * 0.76) * clamp(pace * 0.32));
    const left = belt ? meerkatBelt(car, -1) : undefined;
    const right = belt ? meerkatBelt(car, 1) : undefined;
    const drive = clamp(abs(roam!.felt?.[0] ?? 0) / 8);
    const body = compose(turn(yaw), compose(tilt(car.pitch), bank(car.roll)));
    const [sy, cy] = [sin(yaw), cos(yaw)];
    const loose = roam!.rough > LOOSE;
    for (let i = 0; i < 4; i++) {
      // The wheel that leaves the ground last prints it, and the one before it only scuffs it.
      const [side, front] = [i % 2 ? 1 : -1, i < 2];
      const track = side < 0 ? left : right;
      const down = roam!.down;
      const wheel = belt ? beltEnd(down, side, front) : i;
      const travel = track?.speed ?? speed;
      const dir = travel < 0 ? -1 : 1;
      const skid = max(skidAtSpeed, track?.scrub ?? 0);
      const trailing = front !== dir > 0;
      const duplicate = !trailing && belt && wheel === beltEnd(down, side, !front);
      if (wheel < 0 || duplicate || (!trailing && skid < 0.22) || (down !== undefined && !(down & (1 << wheel)))) {
        prints[i] = null;
        continue;
      }
      const spring = roam!.springs[wheel] ?? 0;
      const ahead = belt ? gauge.stations[wheel >> 1]! * SCALE : front ? ends : -ends;
      const [x, base, z] = move(body, [side * out, spring, -ahead], [car.x, car.y, car.z]);
      // Switching support from one road wheel to another is not a metre of tread travel.
      const prev = prints[i]?.[4] === wheel ? prints[i] : null;
      const [dx, dz] = prev ? [x - prev[0], z - prev[2]] : [0, 0];
      const dist = hypot(dx, dz);
      if (prev && dist < STEP) continue;
      const y = this.floor(x, z);
      if (abs(y - base) > STEP) {
        prints[i] = null;
        continue;
      }
      const run = (prev?.[3] ?? 0) + dist;
      prints[i] = [x, y, z, run, wheel];
      const sweep = hypot(travel, slip + ahead * car.yawRate);
      if (!prev || dist > min(2.7, sweep * dt * 1.48 + 0.62) || abs(y - prev[1]) > 0.12 + dist * 0.57) continue;
      // Sink into soil under load. A pivot scrapes in opposite directions even with no forward speed.
      const pressure = track ? 0.45 + track.load : clamp(1 + spring * 2.8, 0.35, 1.35);
      const load = clamp((sweep - 0.45) / (belt ? 10 : 15) + 0.23 * drive * clamp(sweep / 3));
      const ink = loose ? (belt ? 0.46 : 0.3) + 0.19 * skid : (belt ? 0.1 : 0) + 0.44 * skid;
      const alpha = clamp(ink * (trailing ? 1 : 0.56) * pressure);
      if (alpha > 0.048) {
        const [ax, az] = [(-dz * wide) / dist, (dx * wide) / dist];
        const rise = this.floor(x + ax, z + az) - y;
        if (abs(rise) < 0.161)
          this.marks.push({
            at: [x - dx * 0.5, (y + prev[1]) * 0.5 + 0.016, z - dz * 0.5],
            side: [ax, rise, az],
            half: [dx * 0.5, (y - prev[1]) * 0.5, dz * 0.5],
            born: now,
            run: run - dist * 0.5,
            long: dist * (loose ? 0.5 : -0.5),
            alpha,
            belt,
          });
      }
      const force = clamp((0.045 * load + load * (loose ? max(0.6, roam!.rough) : 0) * 0.98 + skid * 0.64) * pressure);
      if (force < 0.031) continue;
      const smokes = !loose && skid > 0.18;
      const puffs = floor(rand() + dist * (0.49 + force * 1.44) * (trailing ? 1 : 0.49));
      for (let j = 0; j < puffs; j++) {
        const back = rand();
        const roost = loose && rand() < 0.48;
        const aside = side * (0.55 + rand() * 1.27) - 0.19 * slip;
        const drag = roost ? -travel * (0.071 + 0.104 * rand()) : dir * (0.26 + rand() * 0.94) * load;
        const lift = (roost ? 0.25 : 0.47) + 0.65 * rand() + 0.33 * skid;
        const tint = smokes
          ? rand() < 0.78
            ? vapor
            : smoke
          : roost
            ? rand() > 0.27
              ? dirt
              : rock
            : rand() < 0.53
              ? sand
              : ochre;
        this.plumes.push({
          at: [x - dx * back + 0.09 * side * cy, y + 0.11 + (prev[1] - y) * back, z - dz * back + 0.09 * side * sy],
          way: [cy * aside + sy * drag, lift, sy * aside - cy * drag],
          tint,
          born: now,
          roost,
          life: roost ? 0.36 + rand() * 0.31 : 0.57 + rand() * 0.4 + force * (loose ? 1.23 : 0.41),
          radius: (roost ? 0.21 + 0.23 * rand() : 0.29 + 0.26 * rand() + 0.24 * force) * (belt ? 1.4 : 1),
          alpha: (0.29 + 0.22 * rand()) * force * (roost ? 1.34 : 1),
          seed: rand() * 39,
        });
      }
      const count = loose ? floor(rand() + force * dist * 1.45) : 0;
      for (let j = 0; j < count; j++) {
        const [aside, back] = [side * (0.42 + rand() * 1.87) - slip * 0.21, travel * (0.071 + 0.16 * rand())];
        this.grains.push({
          at: [x + side * cy * 0.12, y + 0.095, z + side * sy * 0.12],
          way: [cy * aside - sy * back, 0.71 + force * (0.79 + rand() * 1.62), sy * aside + cy * back],
          born: now,
          size: 0.026 + rand() * 0.041,
          yaw: rand() * PI,
          tint: rand() < 0.51 ? rock : rand() < 0.7 ? ochre : ash,
        });
      }
    }
  }

  /** The two worst bent sides smoke and spark. */
  private faults(car: VehicleState, { vents, arcs }: Trail, now: number): void {
    const { sides } = car.roam!;
    const { rand } = this;
    const [wide, high, amid, long] = SMOKES[car.frame];
    const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
    const bent = [0, 1, 2, 3].filter((i) => sides[i]! > BENT).sort((a, b) => sides[b]! - sides[a]!);
    for (const i of bent.slice(0, 2)) {
      const flank = i % 2 === 1;
      const side = flank ? (i === 1 ? 1 : -1) : sides[3] > sides[1] || (sides[3] === sides[1] && i === 2) ? -1 : 1;
      const much = clamp((sides[i]! - BENT) / (1 - BENT));
      const from = (out: number, up: number, ahead: number) =>
        move(
          body,
          [side * wide * out, high * up, flank ? amid * -side : i === 0 ? -long * ahead : long * ahead],
          [car.x, car.y, car.z],
        );
      const [right] = body;
      if (now >= vents[i]!) {
        vents[i] = now + 0.066 + (1 - much) * 0.119 + rand() * 0.041;
        const drift = side * (0.27 + rand() * 0.39);
        const back = -car.speed * 0.116;
        this.fumes.push({
          at: from(flank ? 1 : 0.6, 1, 0.8),
          way: [
            drift * right[0] - back * sin(car.yaw),
            0.96 + rand() * 0.53 + much * 0.56,
            drift * right[2] + back * cos(car.yaw),
          ],
          born: now,
          life: 0.84 + 0.46 * rand() + much * 0.68,
          tint: rand() > 0.25 ? BLACK : smoke,
          alpha: 0.21 + 0.328 * much,
          radius: 0.142 + rand() * 0.068 + much * 0.071,
          seed: rand() * 36,
        });
      }
      if (now >= arcs[i]!) {
        arcs[i] = now + 0.84 + rand() * 1.46 + (1 - much) * 1.06;
        const way: V = [
          right[0] * side * 0.63 + car.speed * sin(car.yaw),
          0,
          right[2] * side * 0.63 - car.speed * cos(car.yaw),
        ];
        const at = from(flank ? 1.04 : 0.7, 0.86, 1);
        this.arcs.push({ at, way, born: now, seed: floor(rand() * 46982), weld: false });
      }
    }
  }

  draw(time: number): void {
    const { brush } = this;
    this.marks = this.marks.filter((mark) => {
      const age = time - mark.born;
      if (age > STAYS || age < 0) return false;
      const { at, side, half } = mark;
      // A crater takes the marks over it.
      if (abs(this.floor(at[0], at[2]) - at[1]) > 0.13 + abs(half[1])) return false;
      const far = brush.depth(at);
      if (far < 0.01 || far > SEEN) return true;
      const style = mark.belt ? STYLE.belt : STYLE.tyre;
      const fades = mark.alpha * clamp((STAYS - age) / 5);
      brush.quad(at, side, half, mark.long > 0 ? SOIL : RUBBER, fades, style, mark.run, mark.long);
      return true;
    });
    this.plumes = this.plumes.filter((one) => time - one.born < one.life);
    for (const { at, way, born, life, roost, radius, alpha, tint, seed } of this.plumes) {
      const [age, u] = [time - born, (time - born) / life];
      if (age < 0) continue;
      const grow = 1 - exp(-3.45 * u);
      const q = add(along(at, way, grow * 0.71), [0.53 * age, (roost ? 0.08 : 0.19) * age, 0]);
      const size = radius * (0.53 + 1.62 * grow);
      brush.haze(q, size * 1.14, size * (roost ? 0.58 : 0.74), tint, alpha * (1 - u) ** 1.36, seed + 0.42 * age);
    }
    this.grains = this.grains.filter(({ born }) => time - born < 1.18);
    for (const { at, way, born, size, yaw, tint } of this.grains) {
      const age = time - born;
      const [x, y, z] = along(at, way, age);
      const drop = max(this.floor(x, z) + size, y - 4.9 * age * age);
      const [c, s] = [cos(yaw + age * 9) * size, sin(yaw + age * 9) * size];
      brush.shard([x, drop, z], [c, 0, s], [-s, size * 0.6, c], tint, 3, size * 0.66);
    }
    this.fumes = this.fumes.filter(({ born, life }) => time - born < life);
    for (const { at, way, born, life, radius, alpha, tint, seed } of this.fumes) {
      const [age, u] = [time - born, (time - born) / life];
      if (age < 0) continue;
      const grow = 1 - exp(-u * 3.78);
      const drift: V = [age * (0.41 + 0.092 * sin(seed + age * 4.9)), 0, 0.078 * age];
      const wide = radius * (0.37 + 1.49 * grow + 0.57 * u);
      const q = add(along(at, way, 0.38 * grow + 0.47 * age), drift);
      brush.haze(q, wide, wide * 1.16, tint, alpha * (1 - u) ** 1.21, seed + 0.59 * age);
    }
    this.arcs = this.arcs.filter(({ born, weld }) => time - born < (weld ? 0.58 : 0.25));
    for (const arc of this.arcs) this.sparks(arc, time - arc.born);
  }

  private sparks({ at, way, seed, weld }: Arc, t: number): void {
    if (t < 0) return;
    const { brush } = this;
    const rand = rng(seed);
    const bright = weld ? 1 : 0.8;
    for (let j = 0; j < (weld ? 26 : 7); j++) {
      const delay = (weld ? 0.272 : 0.064) * rand();
      const life = (weld ? 0.165 : 0.086) * (0.63 + rand());
      const a = j * 2.39996 + rand() * 0.72;
      const gain = (weld ? 3.53 : 2.2) * (0.35 + rand());
      const out = add(way, [cos(a) * gain, (rand() - 0.22) * (weld ? 4.4 : 2.5), sin(a) * gain]);
      const age = t - delay;
      if (age < 0 || age >= life) continue;
      const path = (s: number) => add(along(at, out, s), [0, -8.9 * s * s, 0]);
      const fades = bright * clamp(1.7 - (age / life) * 1.7);
      brush.streak(path(max(0, age - 0.042)), path(age + 0.013), weld ? 0.013 : 0.007, fades, STYLE.arc);
    }
    const beat = weld && t < 0.31 ? t % 0.087 : t;
    if (beat >= 0.08) return;
    const lit = bright * (1 - beat / 0.08) ** 2;
    brush.glow(at, weld ? 0.317 : 0.239, ICE, lit * 0.59);
    brush.glow(at, weld ? 0.094 : 0.072, white, lit);
  }
}
