// A nest of the Lattice in open country, out of the ground for good where a brood's pod only opens: a skin that beats,
// clasped by claws of root and crystal. A camp's ground is grown over about it and split from nest to nest, so that the
// place is known from far off. All of it is drawn from the state alone.
import { bearing, nestPose } from '../hostiles/assaultPose.ts';
import type { SortieCamp } from '../../rules/operation.ts';
import { marrow, scab, tendril } from '../field/infection.ts';
import { shining } from '../operations/siteKit.ts';
import type { Point } from '../render/g.ts';
import { inView } from '../render/geometry.ts';
import type { Host } from '../run.ts';
import { hashFloat } from './smoke.ts';
import { field, g, near, prefs, run, viewSides } from './frame.ts';
import { fissure, hook, plate, root, shaded, stand, taint } from './growth.ts';
import { supported } from './deckContact.ts';
import { grade, groundDig } from './level.ts';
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

/** Broken mineral plates grip the membrane. All the tips stay inside the room's collision volume. */
function carapace(x: number, y: number, z: number, turn: number, seed: number, dead: boolean) {
  const point = (a: number, reach: number, up: number): Point => [x + cos(a) * reach, y + up, z + sin(a) * reach];
  const heart: Point = [x, y + 0.022, z];
  for (let i = 0; i < 12; i++) {
    const a = turn + (i * pi) / 6;
    const size = hashFloat(seed * 43 + i);
    const reach = 0.86 + 0.079 * size;
    const side = i % 2 ? -1 : 1;
    const tip = dead ? 0.15 + size * 0.07 : 0.6 + size * 0.66;
    const base = point(a, reach, 0.1);
    const left = point(a - 0.23, 0.82, 0.03);
    const right = point(a + 0.23, 0.82, 0.03);
    const seam = point(a + 0.055 * side, reach, tip * 0.51);
    const peak = point(a + 0.17 * side, dead ? 0.94 : 0.71 + 0.18 * size, tip);
    g.tri(heart, point(a + pi / 6, 0.932, 0.01), point(a, 0.932, 0.01), '#290f1b');
    g.tri(left, seam, base, '#341923');
    g.tri(base, seam, right, '#50202b');
    g.tri(left, peak, seam, dead ? '#3c2227' : i % 3 ? '#6e2234' : '#b46749');
    g.tri(seam, peak, right, dead ? '#23151b' : '#36172b');
    g.tri(right, peak, left, '#271321');
    if (!dead) g.rod(seam, peak, 0.014, shining(i % 3 ? 0xeb6546 : 0xffc784), 3);
  }
}

/** What stands round a nest: roots, the claws that clasp it, crystal at its foot, and the soil it lifted. */
function clasped(x: number, z: number, seed: number, dead: boolean, deck?: number) {
  const inside = deck !== undefined,
    y = deck ?? grade(x, z),
    rand = (n: number) => hashFloat(seed * 191 + n),
    turn = rand(0) * 2 * pi;
  if (inside) carapace(x, y, z, turn, seed, dead);
  else taint(x, z, 7.4, turn);
  for (let n = 0; n < 6; n++) {
    const a = turn + ((n + 0.5 * rand(n + 5)) * 2 * pi) / 6,
      [c, s] = [cos(a), sin(a)];
    if (!inside) {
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
    }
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
      // Fold the roots against the shell in a room. Even a split claw must clear the adjacent wall.
      const radius = inside ? r * (dead ? 0.407 : 0.625) : r * wide,
        height = inside ? Math.max(0.11, up * 0.85) : up * (0.9 + 0.2 * rand(n + 18));
      return [x + cos(b) * radius, y + height, z + sin(b) * radius];
    });
    tendril(g, bent, inside ? 0.1 : 0.19, dead ? ['#33232a', '#281a20', '#1c1216', '#130d11'] : n % 3 ? scab : marrow);
    const life = dead ? 'dead' : n % 2 ? 'hot' : 'live';
    if (inside)
      hook(
        x + c * 0.81,
        z + s * 0.81,
        a,
        dead ? 0.18 : 0.52 + 0.36 * rand(n + 21),
        0.1,
        0.086,
        life,
        seed * 19 + n,
        deck,
      );
    else if (n % 2) stand(x + c * 1.5, z + s * 1.5, a, dead ? 0.42 : 0.75 + 0.35 * rand(n + 21), life, seed * 17 + n);
    else hook(x + c * 1.2, z + s * 1.2, a, dead ? 0.3 : 0.55, 0.34, 0.11, life, seed * 19 + n);
  }
  if (!dead) return;
  // What is left of its skin: a torn cup.
  for (let n = 0; n < 12; n++) {
    const at = (k: number, r: number, up: number): Point => {
      const a = turn + (k * 2 * pi) / 12;
      const radius = (inside ? 0.88 : wide) * r;
      return [x + cos(a) * radius, y + (inside ? Math.max(0, up) : up), z + sin(a) * radius];
    };
    const torn = 0.18 + 0.34 * rand(n + 30);
    g.quad(at(n, 0.84, -0.05), at(n, 1, 0.2), at(n + 1, 1, 0.2), at(n + 1, 0.84, -0.05), n % 2 ? '#1c1216' : '#261920');
    g.tri(at(n, 1, 0.2), at(n + 0.5, 1.06, 0.2 + torn), at(n + 1, 1, 0.2), '#33232a');
    g.tri(at(n, 1, 0.2), at(n + 1, 1, 0.2), at(n + 0.5, 0.2, 0.06), '#130c10');
  }
}

function nest(
  x: number,
  z: number,
  left: number,
  seed: number,
  hurt: number,
  t: number,
  deck?: number,
  attack?: Host['assault'],
) {
  const inside = deck !== undefined,
    y = deck ?? grade(x, z),
    dead = left <= 0,
    rand = (n: number) => hashFloat(seed * 191 + n);
  g.cache(
    inside ? `nest/room/${x}/${z}/${seed}` : `nest/${x}/${z}`,
    () => clasped(x, z, seed, dead, deck),
    [x, y, z, dead].join(),
    'visible',
  );
  if (dead || (!inside && !inView(viewSides(), x, y + tall / 2, z, reach))) return;
  // It beats faster the less of it is left, and each beat runs up it from the ground.
  const pace = t * mix(6.5, 2.2, left) + rand(3) * 6,
    beat = prefs.steady ? 0.5 : 0.5 + 0.5 * sin(pace),
    sides = near(x, z) > far ? 6 : 12;
  // The skin caves in along three staggered seams, exposing the hot tissue inside even with motion reduced.
  const torn = clamp((0.8 - left) / 0.65),
    gap = sides / 3,
    splitAt = (k: number) => (k + seed) % gap === 0;
  // Animate only the living membrane. The static roots keep their cache.
  const pose = attack && { ...nestPose(attack), yaw: bearing(attack) };
  const rows = skin.map(([r, up, colour], level) => {
    const wave = prefs.steady ? 0.5 : 0.5 + 0.5 * sin(pace - level * 0.8),
      swell = 1 + 0.05 * wave + 0.07 * hurt + (pose?.bulge ?? 0) * up;
    const ring = Array.from({ length: sides + 1 }, (_, k): Point => {
      const cut = splitAt(k) && level > 0 && level < 5 ? torn : 0,
        a = ((k % sides) * 2 * pi) / sides + level * 0.13 + rand(1) + cut * (level % 2 ? 0.18 : -0.12),
        // Three lobes, so that it is no egg.
        bulge =
          wide *
          r *
          swell *
          (1 - cut * (level === 1 ? 0.18 : 0.51)) *
          (1 + 0.09 * cos(a * 3 + rand(2) * 6) + 0.08 * (rand((k % sides) + 60) - 0.5)),
        spread = bulge + (pose?.open ?? 0) * up ** 5,
        out = inside ? Math.min(0.72, 0.69 * spread) : spread,
        [px, pz] = [x + cos(a) * out, z + sin(a) * out];
      if (pose) {
        const aim = pose.bend * up ** 2;
        return [
          px + sin(pose.yaw) * aim,
          y + tall * (inside ? Math.max(0, up) : up) * (1 - 0.38 * pose.open * up + 0.23 * pose.bulge),
          pz + cos(pose.yaw) * aim,
        ];
      }
      if (inside) return [px, y + tall * Math.max(0, up) * (level > 3 ? 0.976 + 0.024 * beat : 1), pz];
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
      // Stable scars open over successive hits, independent of the pulse and camera.
      const scar = inside && b > 1 && b < 5 && rand(80 + b * 12 + k) < 0.52 * (1 - left);
      g.quad(
        low.ring[k]!,
        high.ring[k]!,
        high.ring[k + 1]!,
        low.ring[k + 1]!,
        scar ? '#33121e' : split ? bruise : k % 2 ? high.tint : shade,
      );
      if (scar) g.rod(low.ring[k]!, high.ring[k + 1]!, 0.016, shining(shaded(0xffae65, 0.45 + hurt)), 3);
      if (split && !inside && sides > 6 && b < 5) g.rod(low.ring[k]!, high.ring[k]!, 0.07 * torn, shining(0xffac71), 4);
      if (sides > 6 && k % 3 === 0 && b < 5) {
        const foot = low.ring[k]!;
        const start: Point = inside && b === 1 ? [foot[0], y + 0.04, foot[2]] : foot;
        g.rod(start, high.ring[k]!, 0.045 - 0.006 * b, shining(shaded(0xff6a58, 0.5 + 0.5 * beat)), 3);
      }
    }
  }
  if (inside) {
    g.glow(x, y + 1.08, z, 0.76, '#ff507a', 0.28 + 0.22 * beat + 0.18 * hurt);
    return;
  }
  g.glow(x, y + tall * 0.9, z, 1.4, '#ff507a', 0.3 + 0.3 * beat);
  g.glow(x, y + 0.2, z, 2.6, '#c91e45', 0.25 + 0.2 * beat);
}

function atGroundNest(foe: Host, at: { x: number; z: number }) {
  return (
    foe.kind === 'nest' &&
    hypot(foe.x - at.x, foe.z - at.z) < 0.5 &&
    Math.abs((foe.lift ?? 0) - grade(foe.x, foe.z)) < 0.3
  );
}

/** A camp owns its ground nests, even when a separate brood is directly upstairs. */
export function campNest(foe: Host) {
  return run.sortie?.camps?.some((camp) => camp.nests.some((at) => atGroundNest(foe, at))) ?? false;
}

export function drawInteriorNest(e: Host, t: number) {
  if (e.kind !== 'nest' || e.t < 0 || campNest(e)) return;
  const { x, z, lift = 0 } = e;
  // Lift is the absolute level reported by the room, including the terrain beneath the building.
  if (e.hp <= 0 && lift > grade(x, z) + 0.3 && field && !supported(field, x, z, lift)) return;
  // Waking a sleeping room gives its nest a new actor ID. Reuse the same growth and GPU batch.
  const seed = Math.floor(hashFloat(77 * x + 19 * lift + 167 * z) * 65536);
  nest(
    x,
    z,
    clamp(e.hp / Math.max(1, e.full)),
    seed,
    clamp(e.hurt / flinches),
    t,
    lift - groundDig(x, z, lift),
    e.assault,
  );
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
  // Inside the service cut, fold roots against the chamber floor. Surface spires
  // would pierce the ceiling and reveal a target through five metres of concrete.
  if (field?.bunker?.camp === id) {
    const { floor } = field.bunker;
    for (const [n, at] of nests.entries()) {
      const own = run.host.find((foe) => atGroundNest(foe, at));
      nest(at.x, at.z, at.left, seed + n, own ? Math.min(1, own.hurt / flinches) : 0, t, floor);
    }
    return;
  }
  g.cache('camp' + id, grown, state, 'visible');
  if (near(x, z) < split) g.cache('camp-ground' + id, broken, state, 'visible');
  for (const [n, at] of nests.entries()) {
    const own = run.host.find((foe) => atGroundNest(foe, at));
    nest(at.x, at.z, at.left, seed + n, own ? Math.min(1, own.hurt / flinches) : 0, t, undefined, own?.assault);
  }
}
