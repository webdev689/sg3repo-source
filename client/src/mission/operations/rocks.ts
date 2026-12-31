// A rock as weather leaves it: more sides than the few it is laid out by, beds that stand out over the ones below, and
// a crown with its corner broken off. It keeps to the outline it is given, which the rules stop bodies and rounds at.
import type { G, Point } from '../render/g.ts';
import { hash } from './facades.ts';
import { stony } from './siteKit.ts';

/** A point `by` times as far from the upright line through `middle`. */
const spread = ([x, y, z]: Point, [u, , w]: Point, by: number): Point => [u + (x - u) * by, y, w + (z - w) * by];
const between = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const middleOf = (ring: readonly Point[]): Point =>
  ring.reduce<Point>(
    ([x, y, z], [u, v, w]) => [x + u / ring.length, y + v / ring.length, z + w / ring.length],
    [0, 0, 0],
  );

/** `ring` with a corner between each two of its own, out where a round rock's would be. */
function rounded(ring: readonly Point[], seed: number): Point[] {
  const middle = middleOf(ring);
  const reach = ([x, , z]: Point) => Math.hypot(x - middle[0], z - middle[2]);
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!,
      half = between(a, b, 0.4 + 0.2 * hash(seed, i, 3)),
      out = (reach(a) + reach(b)) / 2 / Math.max(0.01, reach(half));
    return [
      spread(a, middle, 0.86 + 0.14 * hash(seed, i, 1)),
      spread(half, middle, 1 + (out - 1) * (0.3 + 0.7 * hash(seed, i, 2))),
    ];
  });
}

/** Every ring at which a face changes slope. The survey always takes the near profile. */
export function rockProfile(layers: readonly (readonly Point[])[], seed: number, far = false) {
  // Its foot is about a metre in the ground. What hardly shows over that, or is far off, keeps the few sides it has.
  const tall = layers.at(-1)![0]![1] - layers[0]![0]![1];
  far ||= tall < 1.8;
  const rings = far ? layers : layers.map((ring) => rounded(ring, seed));
  const rows: { ring: readonly Point[]; layer: number }[] = [{ ring: rings[0]!, layer: 0 }];
  for (let q = 1; q < rings.length; q++) {
    const [low, high] = [rings[q - 1]!, rings[q]!],
      last = q === rings.length - 1;
    /** `t` of the way up to the next, `by` as wide there, and no two corners quite alike. */
    const at = (t: number, by: number) => {
      const middle = middleOf(low.map((point, i) => between(point, high[i]!, t)));
      const ring = low.map((point, i) => {
        const up = t + 0.09 * (hash(seed, rows.length * 31 + i, 6) - 0.5);
        return spread(between(point, high[i]!, up), middle, by + 0.13 * (hash(seed, rows.length * 31 + i, 5) - 0.5));
      });
      rows.push({ ring, layer: q });
    };
    if (!far && q === 1 && layers.length < 4 && tall > 2.6) {
      const ledge = 0.5 + 0.22 * hash(seed, q, 8);
      at(ledge - 0.05, 1.05);
      at(ledge + 0.03, 0.93);
    }
    if (last && !far) {
      at(0.87, 0.99);
      const middle = middleOf(high);
      rows.push({ ring: high.map((point, i) => spread(point, middle, 0.62 + 0.3 * hash(seed, i, 9))), layer: q });
    } else rows.push({ ring: high, layer: q });
  }
  return { rows, far };
}

/** A rock over `layers`, rings of as many corners each from its foot to its top. `ink` colours a side of it, by the
 *  layer it rises to and how that face is shaded. */
export function hewn(
  g: Pick<G, 'quad' | 'tri'>,
  layers: readonly (readonly Point[])[],
  ink: (layer: number, side: number, shade: number) => number,
  cap: number,
  seed: number,
  far = false,
) {
  const profile = rockProfile(layers, seed, far);
  const { rows } = profile,
    count = rows[0]!.ring.length,
    share = profile.far ? 1 : 2;
  for (let q = 1; q < rows.length; q++) {
    const [{ ring: low }, { ring: high, layer }] = [rows[q - 1]!, rows[q]!];
    for (let v = 0; v < count; v++) {
      const next = (v + 1) % count,
        shade = profile.far ? 1 : 0.92 + 0.16 * hash(seed, q * 41 + v, 7);
      g.quad(low[v]!, high[v]!, high[next]!, low[next]!, stony(ink(layer, Math.floor(v / share), shade)));
    }
  }
  const crown = rows.at(-1)!.ring,
    top = middleOf(crown);
  for (let v = 0; v < count; v++) g.tri(crown[v]!, crown[(v + 1) % count]!, top, stony(cap));
  // A suspended stone must close against the actual foot, including the
  // intermediate vertices added to its near silhouette.
  return rows[0]!.ring;
}
