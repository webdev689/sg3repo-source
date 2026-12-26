// A nest of the Lattice in open country, out of the ground for good where a brood's pod only opens: a skin that beats,
// clasped by claws of root and crystal. A camp's ground is grown over about it and split from nest to nest, so that the
// place is known from far off. All of it is drawn from the state alone.
import type { SortieCamp } from '../../rules/operation.ts';
import { marrow, scab, tendril } from '../field/infection.ts';
import { shining } from '../operations/siteKit.ts';
import type { Point } from '../render/g.ts';
import { inView } from '../render/geometry.ts';
import { hashFloat } from './effects.ts';
import { g, near, prefs, run, viewSides } from './frame.ts';
import { fissure, hook, plate, root, shaded, stand, taint } from './growth.ts';
import { grade } from './level.ts';
import { atan2, clamp, cos, hypot, mix, pi, sin } from './shared.ts';

const wide = 0.95,
  tall = 1.5;
/** Further than this the facets of a nest, and the splits in a camp's ground, are too small to tell, metres. */
const far = 90,
  split = 170;
/** All of a living nest's skin and its glow lie within this of a point half way up it, metres. */
const reach = 4.5;
/** Seconds a nest shows it was hit. */
const flinches = 0.16;
/** Its skin from the ground to its crown: how far out and how high, in its own widths and heights, and its colour. */
const skin = [
  [0.86, -0.04, '#27121e'],
  [1, 0.24, '#4b1426'],
  [0.94, 0.5, '#7a1830'],
  [0.7, 0.76, '#a8263f'],
  [0.36, 0.94, '#d2404c'],
  [0.05, 1, '#f26a5a'],
] as const;

/** What stands round a nest: roots, the claws that clasp it, crystal at its foot, and the soil it lifted. */
function clasped(x: number, z: number, seed: number, dead: boolean) {
  const y = grade(x, z),
    rand = (n: number) => hashFloat(seed * 191 + n),
    turn = rand(0) * 2 * pi;
  taint(x, z, 7.4, turn);
  for (let n = 0; n < 6; n++) {
    const a = turn + ((n + 0.5 * rand(n + 5)) * 2 * pi) / 6,
      [c, s] = [cos(a), sin(a)];
    plate(
      x,
      z,
      a + 0.4,
      wide + 0.2,
      0.55 + 0.4 * rand(n + 8),
      0.42,
      dead ? 0.12 : 0.2 + 0.14 * rand(n + 9),
      seed * 7 + n,
    );
    root(x + c * wide, z + s * wide, a, 1.9 + 1.6 * rand(n + 12), 0.13, seed * 13 + n, dead);
    // A claw: over the nest while it lives, and fallen open once it is dead.
    const claw = dead
      ? ([
          [0.9, -0.1],
          [1.25, 0.34],
          [1.7, 0.4],
          [2.15, 0.12],
        ] as const)
      : ([
          [1.24, -0.2],
          [1.36, 0.5],
          [1.16, 1.12],
          [0.72, 1.52],
          [0.26, 1.72],
        ] as const);
    const bent = claw.map(([r, up], k): Point => {
      const b = a + 0.1 * k * (rand(n + 15) - 0.3);
      return [x + cos(b) * r * wide, y + up * (0.9 + 0.2 * rand(n + 18)), z + sin(b) * r * wide];
    });
    tendril(g, bent, 0.19, dead ? ['#33232a', '#281a20', '#1c1216', '#130d11'] : n % 3 ? scab : marrow);
    const life = dead ? 'dead' : n % 2 ? 'hot' : 'live';
    if (n % 2) stand(x + c * 1.5, z + s * 1.5, a, dead ? 0.42 : 0.75 + 0.35 * rand(n + 21), life, seed * 17 + n);
    else hook(x + c * 1.2, z + s * 1.2, a, dead ? 0.3 : 0.55, 0.34, 0.11, life, seed * 19 + n);
  }
  if (!dead) return;
  // What is left of its skin: a torn cup.
  for (let n = 0; n < 12; n++) {
    const at = (k: number, r: number, up: number): Point => {
      const a = turn + (k * 2 * pi) / 12;
      return [x + cos(a) * wide * r, y + up, z + sin(a) * wide * r];
    };
    const torn = 0.18 + 0.34 * rand(n + 30);
    g.quad(at(n, 0.84, -0.05), at(n, 1, 0.2), at(n + 1, 1, 0.2), at(n + 1, 0.84, -0.05), n % 2 ? '#1c1216' : '#261920');
    g.tri(at(n, 1, 0.2), at(n + 0.5, 1.06, 0.2 + torn), at(n + 1, 1, 0.2), '#33232a');
    g.tri(at(n, 1, 0.2), at(n + 1, 1, 0.2), at(n + 0.5, 0.2, 0.06), '#130c10');
  }
}

function nest(x: number, z: number, left: number, seed: number, hurt: number, t: number) {
  const y = grade(x, z),
    dead = left <= 0,
    rand = (n: number) => hashFloat(seed * 191 + n);
  g.cache(`nest/${x}/${z}`, () => clasped(x, z, seed, dead), [y, dead].join(), 'visible');
  if (dead || !inView(viewSides(), x, y + tall / 2, z, reach)) return;
  // It beats faster the less of it is left, and each beat runs up it from the ground.
  const pace = t * mix(6.5, 2.2, left) + rand(3) * 6,
    beat = prefs.steady ? 0.5 : 0.5 + 0.5 * sin(pace),
    sides = near(x, z) > far ? 6 : 12;
  // The skin caves in along three staggered seams, exposing the hot tissue inside even with motion reduced.
  const torn = clamp((0.8 - left) / 0.65),
    gap = sides / 3,
    splitAt = (k: number) => (k + seed) % gap === 0;
  const rows = skin.map(([r, up, colour], level) => {
    const wave = prefs.steady ? 0.5 : 0.5 + 0.5 * sin(pace - level * 0.8),
      swell = 1 + 0.05 * wave + 0.07 * hurt;
    const ring = Array.from({ length: sides + 1 }, (_, k): Point => {
      const cut = splitAt(k) && level > 0 && level < 5 ? torn : 0,
        a = ((k % sides) * 2 * pi) / sides + level * 0.13 + rand(1) + cut * (level % 2 ? 0.18 : -0.12),
        // Three lobes, so that it is no egg.
        out =
          wide *
          r *
          swell *
          (1 - cut * (level === 1 ? 0.18 : 0.51)) *
          (1 + 0.09 * cos(a * 3 + rand(2) * 6) + 0.08 * (rand((k % sides) + 60) - 0.5)),
        [px, pz] = [x + cos(a) * out, z + sin(a) * out];
      return [px, y + (level ? 0 : grade(px, pz) - y) + tall * up * (level > 3 ? 1 + 0.03 * beat : 1), pz];
    });
    return { ring, tint: shaded(colour, 0.85 + 0.5 * wave + 1.2 * hurt) };
  });
  for (let b = 1; b < rows.length; b++) {
    const [low, high] = [rows[b - 1]!, rows[b]!],
      shade = shaded(high.tint, 0.78),
      bruise = shaded(high.tint, 1 - 0.82 * torn);
    for (let k = 0; k < sides; k++) {
      const split = torn > 0 && splitAt(k) && b > 1;
      g.quad(
        low.ring[k]!,
        high.ring[k]!,
        high.ring[k + 1]!,
        low.ring[k + 1]!,
        split ? bruise : k % 2 ? high.tint : shade,
      );
      if (split && sides > 6 && b < 5) g.rod(low.ring[k]!, high.ring[k]!, 0.07 * torn, shining(0xffac71), 4);
      if (sides > 6 && k % 3 === 0 && b < 5)
        g.rod(low.ring[k]!, high.ring[k]!, 0.045 - 0.006 * b, shining(shaded(0xff6a58, 0.5 + 0.5 * beat)), 3);
    }
  }
  g.glow(x, y + tall * 0.9, z, 1.4, '#ff507a', 0.3 + 0.3 * beat);
  g.glow(x, y + 0.2, z, 2.6, '#c91e45', 0.25 + 0.2 * beat);
}

/** A camp's ground and its nests, at the mission's time. A post has only its guards. */
export function drawCamp({ x, z, size, radius, nests, cleared }: SortieCamp, id: number, t: number) {
  if (size === 'post') return;
  const seed = 40 * (id + 1),
    dead = cleared !== null,
    state = [x, grade(x, z), z, radius, dead].join(),
    rand = (n: number) => hashFloat(seed + n);
  /** Crystal over all of it, in stands that grow taller and closer toward the nests. */
  const grown = () => {
    for (let n = 0; n < radius * 1.3; n++) {
      const home = nests[n % Math.max(1, nests.length)] ?? { x, z },
        a = rand(n) * 2 * pi,
        out = 2.6 + (radius * 0.75 - 2) * rand(n + 100) ** 1.5,
        high = (0.36 + 0.75 * rand(n + 200)) * mix(1, 0.6, clamp(out / radius));
      const life = dead ? 'dead' : n % 4 ? 'live' : 'hot';
      stand(home.x + cos(a) * out, home.z + sin(a) * out, a, dead ? high * 0.6 : high, life, seed + n * 29);
    }
  };
  /** The soil between: split from each nest to the middle and on outward, stained, and crept over by roots. */
  const broken = () => {
    for (let n = 0; n < 3; n++) {
      const a = ((n + rand(n + 300)) * 2 * pi) / 3,
        out = radius * (0.3 + 0.3 * rand(n + 310)),
        [u, v] = [x + cos(a) * out, z + sin(a) * out];
      // It creeps over ground, and up no cliff.
      if (hypot(grade(u + 3, v) - grade(u - 3, v), grade(u, v + 3) - grade(u, v - 3)) < 4)
        taint(u, v, 7 + 4 * rand(n + 320), a, 0.019 + n * 0.001);
    }
    for (const [n, at] of nests.entries()) {
      const [inward, long] = [atan2(z - at.z, x - at.x), hypot(x - at.x, z - at.z)];
      if (long > 2)
        fissure(at.x + cos(inward) * 1.2, at.z + sin(inward) * 1.2, inward, long, 0.34, 1, seed + n * 7, dead);
      for (let k = 0; k < 4; k++) {
        const a = inward + 0.9 + ((k + 0.6 * rand(k + n * 9 + 330)) * (2 * pi - 1.8)) / 4,
          from = 1.3 + rand(k + 340);
        fissure(
          at.x + cos(a) * from,
          at.z + sin(a) * from,
          a,
          2.6 + 4 * rand(k + n * 5 + 350),
          0.26,
          1,
          seed + n * 31 + k,
          dead,
        );
        root(
          at.x + cos(a + 0.5) * 1.1,
          at.z + sin(a + 0.5) * 1.1,
          a + 0.5,
          3 + 3 * rand(k + n + 360),
          0.17,
          seed + n * 37 + k,
          dead,
        );
      }
    }
  };
  g.cache('camp' + id, grown, state, 'visible');
  if (near(x, z) < split) g.cache('camp-ground' + id, broken, state, 'visible');
  for (const [n, at] of nests.entries()) {
    const own = run.host.find((foe) => foe.kind === 'nest' && hypot(foe.x - at.x, foe.z - at.z) < 0.5);
    nest(at.x, at.z, at.left, seed + n, own ? Math.min(1, own.hurt / flinches) : 0, t);
  }
}
