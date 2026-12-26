// Where the Lattice breaks out of a mission's ground. While it comes, the soil splits, plates of it are heaved up and
// crystal pushes through between them; then the skin over its throat tears and what was called climbs out, a surge at
// a time. Once the last is up it dies back, and the ground keeps the scar.
import type { SortieState } from '../../rules/operation.ts';
import { marrow, scab } from '../field/infection.ts';
import { shining } from '../operations/siteKit.ts';
import type { Point } from '../render/g.ts';
import { red } from './draw.ts';
import { g, near, prefs, run } from './frame.ts';
import { bed, fissure, hook, plate, root, shaded, stand, taint } from './growth.ts';
import { grade } from './level.ts';
import { groundStamp } from './groundStamp.ts';
import { clamp, cos, ease, hypot, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';
import { nearest, type Place } from './wayHud.ts';

/** Nothing of a breach is drawn from further than this, metres. */
const seen = 420;
/** How far out those it sent for climb up, metres (`breach.rs`), which is as wide as its throat. */
const throat = 2.6;
/** How many surges come up and the seconds between two (`breach.rs`), and those the soil of one is in the air. */
const surges = 4,
  surge = 3.5,
  thrown = 0.95;
/** Seconds one takes to die back once the last is up. */
const dies = 2.6;
/** The most scars the ground shows. */
const most = 12;

type Opening = NonNullable<SortieState['breach']>;
/** What has closed on this mission, when, and what the last frame showed open. */
let scars: { readonly at: Place; readonly since: number }[] = [];
let last: { readonly t: number; readonly mouths: readonly Place[] } = { t: 0, mouths: [] };

const seedOf = ({ x, z }: Place) => Math.abs(Math.round(x * 3.1 + z * 7.7)) % 9973;

/** Down its throat: ribs of flesh that close on a light a long way in. */
const gullet = () =>
  floorStamp('breachGullet', 96, 96, (b) => {
    for (let v = 0; v < 96; v++)
      for (let u = 0; u < 96; u++) {
        const [dx, dy] = [u - 47.5, v - 47.5],
          r = hypot(dx, dy) / 47,
          a = Math.atan2(dy, dx),
          grain = hashFloat(v * 96 + u);
        if (r > 1) continue;
        const rib = sin(a * 14 + 3 * sin(r * 9)) * 0.5 + 0.5,
          ring = sin(r * 34 + 1.6 * sin(a * 5)) * 0.5 + 0.5,
          wet = 0.55 * ring + 0.45 * rib;
        b.fillStyle =
          r < 0.2
            ? ['#ff9a5c', '#f8623f', '#d93a34'][Math.floor(grain * 3)]!
            : r < 0.34
              ? grain < 0.5
                ? '#8d1a2c'
                : '#5d1322'
              : wet > 0.74
                ? '#7a1f30'
                : wet > 0.5
                  ? '#4b1322'
                  : wet > 0.26
                    ? '#2a0b15'
                    : '#12060b';
        b.fillRect(u, v, 1, 1);
      }
  });

/** A ring of `sides` points about its middle: how far out each is and how high, `rough` more or less. */
function ringed({ x, z }: Place, sides: number, seed: number, rough = 0.15) {
  return (k: number, r: number, high: number): Point => {
    const n = k % sides,
      a = (n * 2 * pi) / sides,
      out = r * (1 + rough * (hashFloat(seed + n) - 0.5)),
      [u, v] = [x + cos(a) * out, z + sin(a) * out];
    return [u, grade(u, v) + high * (1 + 2 * rough * (hashFloat(seed + n * 3) - 0.5)), v];
  };
}

/** The rim of its throat, of flesh drawn up out of the soil: `up` of it is out, and the skin tears as it is `open`. */
function lip(at: Place, up: number, open: boolean, seed: number, dead: boolean) {
  const sides = 20,
    ring = ringed(at, sides, seed, 0.2),
    ink = dead ? ['#1c1216', '#2b1c22', '#23161b', '#110c0f'] : scab,
    high = 0.56 * up;
  // From down its throat, over the rim and to the soil outside. The ground is not cut, so the walls start on it.
  const rows = [
    ...(open
      ? ([
          [0.7, 0.05],
          [1.35, 0.07],
          [2, high * 0.5],
        ] as const)
      : []),
    ...([
      [throat, high * 0.94],
      [throat + 0.32, high],
      [throat + 1.15, -0.06],
    ] as const),
  ];
  const walls = dead ? ['#0b0709', '#120b0e', '#1a1014'] : ['#7d1a2a', '#3a0f1c', '#5a1726'];
  for (let k = 0; k < sides; k++) {
    for (let b = 1; b < rows.length; b++) {
      const [[r0, h0], [r1, h1]] = [rows[b - 1]!, rows[b]!],
        inside = b <= rows.length - 3;
      const colour = inside ? shaded(walls[b - 1]!, k % 2 ? 1 : 0.72) : ink[(k + b) % 4]!;
      g.quad(ring(k, r0, h0), ring(k + 1, r0, h0), ring(k + 1, r1, h1), ring(k, r1, h1), colour);
    }
    const crest = ring(k, throat + 0.3, high + 0.02);
    // Cords over the rim, and down into it where it is open.
    if (k % 2 === 0) {
      const cord = dead ? '#33242a' : marrow[k % 4 ? 1 : 2]!;
      g.rod(crest, ring(k, throat + 1.05, 0), 0.05, cord, 3);
      if (open) g.rod(crest, ring(k, 1.5, 0.12), 0.045, cord, 3);
    }
    // The skin's rags, thrown out over the rim, and the hooks that held it, which stand round its mouth.
    if (!open && !dead) continue;
    const a = ((k + 0.5) * 2 * pi) / sides,
      out = throat + 0.5 + 0.7 * hashFloat(seed + k + 40),
      [u, v] = [at.x + cos(a) * out, at.z + sin(a) * out];
    if (k % 2) {
      const tip: Point = [u, grade(u, v) + 0.1 + 0.25 * hashFloat(seed + k + 60), v];
      g.tri(crest, ring(k + 1, throat + 0.3, high + 0.02), tip, dead ? ink[2]! : k % 4 === 1 ? '#6d1b2b' : '#8f2a38');
    } else {
      const tall = 0.7 + 0.6 * hashFloat(seed + k + 70),
        life = dead ? 'dead' : 'hot';
      hook(
        at.x + cos(a) * throat,
        at.z + sin(a) * throat,
        a + pi,
        high + tall * (dead ? 0.4 : 1),
        0.5,
        0.12,
        life,
        seed + k,
      );
    }
  }
}

/** The skin stretched over it before it tears, `k` of the way up. */
function blister(at: Place, k: number, seed: number) {
  const sides = 18,
    ring = ringed(at, sides, seed + 7, 0.24),
    rows = [
      [1, 0.04],
      [0.86, 0.42],
      [0.62, 0.78],
      [0.32, 0.97],
      [0.06, 1.03],
    ] as const,
    ink = ['#3d1020', '#5c162b', '#7a1f33', '#9c2c3f'];
  for (let n = 0; n < sides; n++)
    for (let b = 1; b < rows.length; b++) {
      const [[r0, h0], [r1, h1]] = [rows[b - 1]!, rows[b]!];
      const [p, q] = [ring(n, throat * r0, k * h0), ring(n, throat * r1, k * h1)];
      g.quad(
        p,
        q,
        ring(n + 1, throat * r1, k * h1),
        ring(n + 1, throat * r0, k * h0),
        shaded(ink[b - 1]!, n % 2 ? 1 : 0.8),
      );
      // What moves under it shows through in threads.
      if ((n * 5 + b) % 3 === 0) g.rod(p, q, 0.035, shining(b > 2 ? 0xff7a52 : 0xd8323a), 3);
    }
}

type Layer = (at: Place, part: number, open: boolean, dead?: boolean) => void;
/** How far the soil under one is heaved up, `part` of the way through the ground. */
const heaved = (part: number) => ease((part - 0.22) / 0.78);
/** What one is made of, each with how many steps it grows in: only the layer that took a step is built again, and no
 *  two of them step together. All of it is grown at 1. */
const layers: Readonly<Record<string, readonly [steps: number, draw: Layer]>> = {
  stain: [9, ({ x, z }, part) => taint(x, z, 6 + 10 * ease(part * 1.2), seedOf({ x, z }))],
  splits: [
    29,
    ({ x, z }, part, _open, dead) => {
      const seed = seedOf({ x, z });
      for (let n = 0; n < 9; n++) {
        const a = ((n + 0.5 * hashFloat(seed + n)) * 2 * pi) / 9,
          from = 0.35 + 1.9 * heaved(part),
          long = 2.4 + 3.4 * hashFloat(seed + n + 20);
        fissure(x + cos(a) * from, z + sin(a) * from, a, long, 0.24, ease(part * 1.35), seed + n * 17, dead);
      }
    },
  ],
  soil: [
    53,
    ({ x, z }, part, _open, dead) => {
      const [seed, up] = [seedOf({ x, z }), heaved(part)];
      if (!up) return;
      for (let n = 0; n < 10; n++) {
        const a = ((n + 0.7 * hashFloat(seed + n + 80)) * 2 * pi) / 10,
          lift = up * (0.34 + 0.42 * hashFloat(seed + n + 90)) * (dead ? 0.6 : 1),
          [deep, half] = [0.9 + 0.8 * hashFloat(seed + n + 100), 0.62 + 0.3 * hashFloat(seed + n)];
        plate(x, z, a, throat + 0.35, deep, half, lift, seed + n * 13);
      }
    },
  ],
  flesh: [
    47,
    (at, part, open, dead = false) => {
      const [seed, up, { x, z }] = [seedOf(at), heaved(part), at];
      if (!up) return;
      lip(at, up, open, seed, dead);
      if (!open) blister(at, up, seed);
      // The ground is not cut, so what is under it is painted.
      else if (!dead) groundStamp(gullet(), x, 0.045, z, 2.1, 2.1, seed, true);
    },
  ],
  roots: [
    37,
    ({ x, z }, part, _open, dead) => {
      const seed = seedOf({ x, z });
      for (let n = 0; n < 7; n++) {
        const a = ((n + 0.4) * 2 * pi) / 7 + hashFloat(seed + n + 120),
          long = 3.4 * heaved(part) * (0.7 + 0.6 * hashFloat(seed + n));
        if (long) root(x + cos(a) * throat, z + sin(a) * throat, a, long, 0.17, seed + n, dead);
      }
    },
  ],
  crystal: [
    43,
    ({ x, z }, part, _open, dead) => {
      const [seed, pushed] = [seedOf({ x, z }), ease((part - 0.36) / 0.64)];
      if (!pushed) return;
      // Taller by the rim, and all of them leaning out of its way.
      for (let n = 0; n < 9; n++) {
        const a = ((n + 0.8 * hashFloat(seed + n + 140)) * 2 * pi) / 9,
          out = throat + 0.8 + 2.6 * hashFloat(seed + n + 160) ** 1.6,
          high = pushed * (1.5 - 0.27 * (out - throat)) * (dead ? 0.55 : 1);
        stand(x + cos(a) * out, z + sin(a) * out, a, high, dead ? 'dead' : n % 3 ? 'live' : 'hot', seed + n * 41);
      }
    },
  ],
};

/** What a layer of one is kept under. */
const kept = (name: string, { x, z }: Place) => `mouth/${name}/${x}/${z}`;

/** One that is `part` of the way through the ground, or what is left of it. */
function grown(at: Place, part: number, open: boolean, dead = false) {
  const y = grade(at.x, at.z);
  for (const [name, [steps, draw]] of Object.entries(layers)) {
    const now = Math.ceil(part * steps) / steps;
    g.cache(kept(name, at), () => draw(at, now, open, dead), [y, now, open, dead].join(), 'visible');
  }
}

/** The soil a surge throws up, `age` seconds after it. */
function clods(at: Place, age: number) {
  const seed = seedOf(at) + 400,
    y = grade(at.x, at.z);
  for (let n = 0; n < (prefs.steady ? 6 : 16); n++) {
    const a = hashFloat(seed + n) * 2 * pi,
      out = throat * 0.4 + age * (1.6 + 3.2 * hashFloat(seed + n + 30)),
      up = age * (3.2 + 3.4 * hashFloat(seed + n + 60)) - 6.4 * age * age;
    if (up < 0) continue;
    const size = 0.08 + 0.17 * hashFloat(seed + n + 90);
    const [u, v] = [at.x + cos(a) * out, at.z + sin(a) * out];
    g.box(u, y + up, v, size, size * 0.8, size * 1.2, n % 4 ? shaded(bed(), 0.9) : '#5c162b', a, age * 7, age * 5 + n);
  }
}

/** One mouth of the breach that is on. */
function mouth(at: Place, { left, span }: Opening, t: number) {
  const { x, z } = at,
    y = grade(x, z),
    open = left <= 0,
    part = clamp(1 - left / span);
  grown(at, part, open);
  const beat = prefs.steady ? 0.6 : 0.5 + 0.4 * sin(t * (4 + 14 * part));
  g.glow(x, y + 0.35, z, 1.4 + 2.2 * part, '#ff3d2e', open ? 0.75 : beat * (0.25 + 0.5 * part));
  if (!open) return;
  g.glow(x, y + 0.2, z, 1.2, '#ff9a5c', 0.55 + 0.25 * beat);
  // Sparks off its walls, each on its own way up.
  for (let n = 0; n < (prefs.steady ? 0 : 7); n++) {
    const way = (t * (0.32 + 0.2 * hashFloat(n)) + hashFloat(n + 9)) % 1,
      a = n * 2.4 + way * 1.5;
    g.glow(x + cos(a) * way * 1.7, y + 0.2 + way * 2.4, z + sin(a) * way * 1.7, 0.11, '#ff8a5a', 0.9 * (1 - way));
  }
  const since = -left % surge;
  if (since < thrown && -left < surges * surge) clods(at, since);
}

/** What the ones before left behind: they die back, then lie as they are. */
function scarred(sortie: SortieState) {
  const { t, breach } = sortie;
  if (t < last.t) scars = [];
  if (!breach || breach.mouths[0]?.x !== last.mouths[0]?.x) {
    const [first] = last.mouths;
    if (first && t >= last.t) scars = [...scars, ...last.mouths.map((at) => ({ at, since: t }))];
    // Those it shows no more leave nothing behind in the card's memory.
    for (const { at } of scars.splice(0, scars.length - most))
      for (const name in layers) g.cache(kept(name, at), () => undefined, 'gone', 'unseen');
    last = { t, mouths: breach?.mouths ?? [] };
  } else last = { t, mouths: last.mouths };
  for (const { at, since } of scars) {
    if (near(at.x, at.z) > seen) continue;
    const gone = clamp((t - since) / dies),
      y = grade(at.x, at.z);
    grown(at, 1, true, true);
    if (gone < 1) g.glow(at.x, y + 0.3, at.z, 2.6 * (1 - gone), '#ff3d2e', 0.7 * (1 - gone));
  }
}

/** Every mouth of a breach, and the scars of those before it. A frame has one point light, so the nearest has it. */
export function drawBreach(sortie: SortieState) {
  scarred(sortie);
  const { breach, t } = sortie;
  if (!breach) return;
  for (const place of breach.mouths) if (near(place.x, place.z) < seen) mouth(place, breach, t);
  const { x, z } = nearest(run.p, breach.mouths),
    part = clamp(1 - breach.left / breach.span);
  g.light(x, grade(x, z) + 1, z, red, 0.14 + 0.3 * part, 11);
}
