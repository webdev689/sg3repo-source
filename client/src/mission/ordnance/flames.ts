// Everything that burns, drawn: the globs in the air, the fires where they lie, the bodies alight, and the smoke,
// sparks and ash that leave them. The rules own the fire; what drifts off it here is for the eye alone.
import type { FireState } from '../../rules/ordnance.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { abs, along, clamp, cos, dot, exp, hypot, max, min, rng, sin, UP, type V } from './kit.ts';
import { placeOf, stream, type Nozzle } from './stream.ts';

const KIND = { ball: 0, tongue: 1, soot: 2, spark: 3, bloom: 4 } as const;
type Kind = keyof typeof KIND;

/** A body alight: where it stands or lies, how tall and wide it is, and how long it still burns. */
export interface Alight {
  id: number;
  x: number;
  y: number;
  z: number;
  burn: number;
  lying: boolean;
  /** Its height standing, the height its middle is taken at, and its width. */
  tall: number;
  high: number;
  body: number;
}

interface Loose {
  kind: Kind;
  at: V;
  v: V;
  born: number;
  life: number;
  size: number;
  grow: number;
  heat: number;
  rise: number;
  seed: number;
  turn: number;
  spin: number;
}

/** Where a spark flies is no one's harm, so it is by chance; the generator keeps two runs of a page alike. */
const chance = rng(20261);
const jitter = (k: number) => (chance() - 0.5) * 2 * k;

/** One fire where it lies, by the rules' places: `[x, y, z, nx, ny, nz, fuel, heat, born, seed]`. */
export function patch(q: readonly number[]) {
  const [x = 0, y = 0, z = 0, nx = 0, ny = 1, nz = 0, fuel = 0, heat = 0, , seed = 0] = q;
  return { x, y, z, nx, ny, nz, fuel, heat, seed, steep: ny < 0.7 };
}

/** The cards laid last, and what each sorts by. */
const FLOATS = 11;
const MOST = 2600;

export class Flames {
  private loose: Loose[] = [];
  private readonly data = new Float32Array(MOST * FLOATS);
  private readonly order = new Float32Array(MOST);
  private readonly index = new Uint16Array(MOST);
  private count = 0;
  private readonly layer: StrikeLayer;

  constructor(layer: StrikeLayer) {
    this.layer = layer;
  }
  reset(): void {
    this.loose = [];
  }

  /** Lays one card, sorted with the rest by how far off it is. */
  readonly put = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    turn: number,
    kind: Kind,
    heat: number,
    seed: number,
    fade = 1,
  ): void => {
    if (this.count >= MOST) return;
    const { eye, ahead } = this.layer.view;
    const far = (x - eye[0]) * ahead[0] + (y - eye[1]) * ahead[1] + (z - eye[2]) * ahead[2];
    if (far < 0.12 || far > 95 || (kind === 'spark' && far < 2.2)) return;
    this.data.set([x, y, z, w, h, turn, KIND[kind], heat, seed, 0, fade], this.count * FLOATS);
    this.order[this.count++] = far + (kind === 'soot' ? 0.35 : kind === 'bloom' ? 0.6 : 0);
  };

  /** Something that drifts on its own once made: a burst of flame, smoke, a spark. */
  spawn(kind: Kind, at: V, v: V, born: number, life: number, size: number, grow: number, heat: number, rise = 0): void {
    if (this.loose.length > 900) this.loose.splice(0, 40);
    this.loose.push({
      kind,
      at,
      v,
      born,
      life,
      size,
      grow,
      heat,
      rise,
      seed: chance() * 40,
      turn: chance() * 6.28,
      spin: (chance() - 0.5) * 1.4,
    });
  }

  /** The foot of the beam: molten drops and sparks thrown out, steam and soot drawn up it. */
  spit(at: V, time: number, dt: number): void {
    const go = (rate: number) => chance() < rate * dt;
    for (let i = 0; i < 3; i++) {
      if (!go(34)) continue;
      const a = chance() * 6.28;
      const v = 2 + 5.5 * chance();
      const from: V = [at[0] + cos(a) * 0.4, at[1] + 0.1, at[2] + sin(a) * 0.4];
      const way: V = [cos(a) * v, 2.2 + 5 * chance(), sin(a) * v];
      this.spawn('spark', from, way, time, 0.35 + 0.7 * chance(), 0.045 + 0.04 * chance(), 0, 1.15, -5.5);
    }
    if (go(17)) {
      const a = chance() * 6.28;
      const from: V = [at[0] + cos(a) * 0.7, at[1] + 0.1, at[2] + sin(a) * 0.7];
      const way: V = [cos(a) * 2.4, 0.9 + 1.2 * chance(), sin(a) * 2.4];
      this.spawn('ball', from, way, time, 0.34 + 0.2 * chance(), 0.32, 1.5, 1.05, 1);
    }
    if (go(9)) {
      const a = chance() * 6.28;
      const from: V = [at[0] + cos(a) * 1.3, at[1] + 0.35, at[2] + sin(a) * 1.3];
      const way: V = [cos(a) * 0.8 + 0.3, 1.7 + chance(), sin(a) * 0.8];
      this.spawn('soot', from, way, time, 1.9 + 1.4 * chance(), 0.7, 1, 0.8, 0.25);
    }
  }

  /** Burning fuel striking something that faces `face`, having flown along `d`, `hard` metres a second. */
  splash(at: V, face: V, d: V, hard: number, time: number, small = false): void {
    const slide = 1.7 * (1 - abs(dot(face, d)));
    for (let i = 0; i < (small ? 1 : 2); i++) {
      const way: V = [
        face[0] * (0.5 + chance()) + d[0] * slide + jitter(1.3),
        face[1] * 0.7 + 0.5 + chance() * 1.3,
        face[2] * (0.5 + chance()) + d[2] * slide + jitter(1.3),
      ];
      this.spawn('ball', along(at, face, 0.12), way, time, 0.34 + 0.3 * chance(), small ? 0.22 : 0.5, 1.6, 1.02, 1.1);
    }
    if (hard > 9 || chance() < 0.3) for (let i = 0; i < (small ? 1 : 2); i++) this.spark(at, face, time, 2.4);
    if (small || chance() >= 0.3) return;
    const way: V = [jitter(0.4) + face[0] * 0.5, 1.1 + chance(), jitter(0.4) + face[2] * 0.5];
    this.spawn('soot', along(at, face, 0.4), way, time, 1.5 + chance() * 1.3, 0.55, 1.15, 0.35, 0.35);
  }
  spark(at: V, face: V, time: number, hard = 1.6): void {
    const way: V = [
      face[0] * hard * chance() + jitter(1.4),
      1 + chance() * hard * 1.3,
      face[2] * hard * chance() + jitter(1.4),
    ];
    this.spawn('spark', along(at, face, 0.08), way, time, 0.5 + chance() * 1.1, 0.03 + 0.025 * chance(), 0, 1.1, -1.6);
  }

  /** The last of a burnt body goes as ash on the air. `high` once sheds sparks as well, as one the beam takes does. */
  ash(x: number, y: number, z: number, large: boolean, time: number, high = 0): void {
    for (let i = 0; i < (large ? 16 : 9); i++) {
      const soot = i % 3 > 0;
      const from: V = [x + jitter(0.5), y + 0.12 + chance() * 0.2, z + jitter(0.4)];
      const way: V = [0.35 + jitter(0.4), 0.35 + chance() * 0.7, jitter(0.4)];
      const [life, size, rise] = soot ? [1.6 + chance(), 0.26, 0.1] : [1 + chance(), 0.035, -0.25];
      this.spawn(soot ? 'soot' : 'spark', from, way, time, life, size, 0.25, 0.55, rise);
    }
    if (high)
      for (let i = 0; i < 14; i++) {
        const from: V = [x + jitter(0.35), y + chance() * high, z + jitter(0.35)];
        const way: V = [jitter(1.2), 1.5 + 3 * chance(), jitter(1.2)];
        this.spawn('spark', from, way, time, 0.5 + 0.6 * chance(), 0.05, 0, 1.15, -1.5);
      }
  }

  /** What burns keeps making smoke and sparks, at a rate that does not depend on the frame. */
  breathe(fire: FireState | undefined, bodies: readonly Alight[], dt: number, time: number): void {
    const { eye } = this.layer.view;
    for (const one of fire?.patches ?? []) {
      const q = patch(one);
      if (q.heat < 0.25) continue;
      const top: V = [q.x + q.nx * 0.2 + jitter(0.2), q.y + 0.55 + q.heat * 0.45, q.z + q.nz * 0.2 + jitter(0.2)];
      if (chance() < dt * 0.85 * q.heat) {
        const way: V = [jitter(0.22) + 0.28, 0.95 + 0.5 * chance(), jitter(0.22)];
        this.spawn('soot', top, way, time, 2.2 + 1.5 * chance(), 0.5 + 0.2 * q.heat, 0.62, 0.5 * q.heat, 0.12);
      }
      if (hypot(q.x - eye[0], q.z - eye[2]) < 34 && chance() < dt * 1.5 * q.heat)
        this.spark([q.x + jitter(0.2), q.y + 0.25, q.z + jitter(0.2)], UP, time, 1.5);
    }
    for (const f of bodies) {
      const low = f.lying ? 0.3 : f.high;
      if (chance() < dt * 3.2) {
        const from: V = [f.x + jitter(0.2), f.y + low + 0.25, f.z + jitter(0.2)];
        this.spawn('soot', from, [jitter(0.25) + 0.2, 1.1, jitter(0.25)], time, 1.7 + chance(), 0.4, 0.8, 0.7, 0.2);
      }
      if (chance() < dt * 5) this.spark([f.x + jitter(0.3), f.y + low * chance(), f.z + jitter(0.3)], UP, time, 1.6);
    }
  }

  draw(
    fire: FireState | undefined,
    bodies: readonly Alight[],
    time: number,
    steady: boolean,
    own: number,
    nozzle: Nozzle | undefined,
    jets?: ReadonlyMap<number, Nozzle>,
  ): void {
    this.count = 0;
    const globs = fire?.globs ?? [];
    for (const seat of new Set([own, ...globs.map((glob) => glob[11] ?? 0)]))
      stream(this.layer, globs, time, seat, seat === own ? nozzle : jets?.get(seat), this.put, seat !== own);
    for (const g of globs) {
      const [x = 0, y = 0, z = 0, , , , born = 0, seed = 0, , push = 0, loose = 0] = g;
      if (!loose) continue;
      const age = time - born;
      // What a jet splashes off a wall is fatter than what the beam throws.
      const size = push < 0.45 ? 0.2 + 0.3 * age : 0.15 + 0.24 * age;
      this.put(x, y, z, size, size, seed, 'ball', 1.05 - age * 0.4, seed);
    }
    for (const one of fire?.patches ?? []) this.lying(one, time, steady);
    for (const f of bodies) this.alight(f, time, steady);
    this.drifting(time);
    this.sorted();
  }

  private lying(one: readonly number[], time: number, steady: boolean): void {
    const q = patch(one);
    const { eye } = this.layer.view;
    const far = hypot(q.x - eye[0], q.z - eye[2]);
    const tongues = q.heat < 0.2 || far > 30 ? 1 : q.fuel > 3 ? 4 : q.fuel > 1 ? 3 : 2;
    const tall = (0.42 + 0.2 * min(q.fuel, 5)) * q.heat + 0.16;
    for (let i = 0; i < tongues; i++) {
      const a = q.seed * 6.1 + i * 2.4;
      const r = i ? 0.17 + 0.1 * ((q.seed * (i + 3)) % 1) : 0;
      const beat = steady ? 1 : 0.86 + 0.2 * sin(time * (5.3 + ((q.seed + i) % 3)) + q.seed * 3 + i * 2);
      const h = tall * beat * (i ? 0.62 + 0.28 * ((q.seed * (i * 3 + 1)) % 1) : 1);
      const w = (0.5 + 0.09 * min(q.fuel, 4)) * (i ? 0.74 : 1);
      const lean = q.steep ? 0.1 : 0;
      this.put(
        q.x + q.nx * lean + r * cos(a),
        q.y - 0.06 - (q.steep ? 0.12 : 0),
        q.z + q.nz * lean + r * sin(a),
        w,
        h * 1.2,
        0,
        'tongue',
        min(1.12, 0.62 + q.heat * 0.52),
        q.seed + i * 1.7,
        min(1, q.heat * 3),
      );
    }
    if (far < 40)
      this.put(
        q.x + q.nx * 0.12,
        q.y + 0.24,
        q.z + q.nz * 0.12,
        1.5 + q.heat,
        1.2 + q.heat * 0.8,
        0,
        'bloom',
        0.17 * q.heat,
        q.seed,
      );
  }

  private alight(f: Alight, time: number, steady: boolean): void {
    const { eye } = this.layer.view;
    const [s, big] = [clamp(f.burn / 1.2, 0.25, 1), f.tall / 2.35];
    const m = hypot(eye[0] - f.x, eye[2] - f.z) || 1;
    const [fx, fz] = [((eye[0] - f.x) / m) * 0.2, ((eye[2] - f.z) / m) * 0.2];
    (f.lying ? DOWN : STANDING).forEach(([side, up], i) => {
      const a = f.id * 1.7 + i * 2.1;
      const beat = steady ? 1 : 0.85 + 0.22 * sin(time * (6 + i) + a);
      const [x, z] = f.lying
        ? [side * cos(f.id) * f.tall * 0.5, side * sin(f.id) * f.tall * 0.5]
        : [sin(a) * side * f.body * 2.2, cos(a) * side * f.body * 2.2];
      const w = (0.6 + 0.14 * sin(a)) * (0.55 + 0.45 * big) * s + 0.1;
      const h = (f.lying ? 0.5 : 0.82 - up * 0.1) * (0.45 + 0.55 * big) * beat * s + 0.12;
      const y = f.y + up * (f.lying ? 1 : f.high) - 0.05;
      this.put(f.x + x + fx, y, f.z + z + fz, w, h, 0, 'tongue', 1.02, f.id * 3.7 + i);
    });
    const middle = f.y + (f.lying ? 0.3 : f.high * 0.55);
    this.put(f.x + fx, middle, f.z + fz, 2.4 * big + 0.6, 2.6 * big + 0.5, 0, 'bloom', 0.3 * s, f.id);
  }

  private drifting(time: number): void {
    this.loose = this.loose.filter((e) => time - e.born < e.life);
    const { eye } = this.layer.view;
    for (const e of this.loose) {
      const t = time - e.born;
      if (t < 0) continue;
      const f = t / e.life;
      const drag = (1 - exp(-1.5 * t)) / 1.5;
      const spark = e.kind === 'spark';
      const x = e.at[0] + e.v[0] * drag;
      const y = e.at[1] + e.v[1] * (spark ? t : drag) + e.rise * t * t * (spark ? 1 : 0.5);
      const z = e.at[2] + e.v[2] * drag;
      const s = e.size + e.grow * t;
      const turn = e.turn + e.spin * t;
      if (spark) {
        const w = e.size * max(1, hypot(x - eye[0], y - eye[1], z - eye[2]) * 0.12);
        const [u, v] = [x + 0.05 * sin(t * 7 + e.seed), z + 0.05 * cos(t * 6 + e.seed)];
        this.put(u, y, v, w, w, 0, 'spark', 1.15 * (1 - f), e.seed);
      } else if (e.kind === 'soot') {
        const fade = 0.85 * sin(min(1, f * 4) * 1.5708) * (1 - f) ** 0.7;
        this.put(x, y, z, s, s, turn, 'soot', e.heat * max(0, 1 - f * 3.2), e.seed, fade);
      } else this.put(x, y, z, s, s, turn, 'ball', e.heat * (1 - f * 0.75), e.seed);
    }
  }

  /** Lays the cards farthest first, so that smoke lies over what is behind it and under what is in front. */
  private sorted(): void {
    const { count, order, index, data, layer } = this;
    for (let i = 0; i < count; i++) index[i] = i;
    index.subarray(0, count).sort((a, b) => order[b]! - order[a]!);
    const place = layer.jet.count ? placeOf(layer) : Infinity;
    layer.jet.behind = index.subarray(0, count).findIndex((i) => order[i]! <= place);
    if (layer.jet.behind < 0) layer.jet.behind = count;
    for (let i = 0; i < count; i++) {
      const at = layer.flames.next();
      if (at < 0) return;
      const from = index[i]! * FLOATS;
      layer.flames.data.set(data.subarray(from, from + FLOATS), at);
    }
  }
}

/** Where the tongues stand on a body: to its side, and up it. */
const STANDING = [
  [-0.25, 0.02],
  [0.24, 0.12],
  [-0.2, 0.3],
  [0.22, 0.42],
  [-0.12, 0.58],
  [0.1, 0.72],
  [0, 0.86],
] as const;
const DOWN = [
  [-0.6, 0.02],
  [-0.25, 0.05],
  [0.1, 0.02],
  [0.45, 0.06],
  [0.7, 0.02],
] as const;
