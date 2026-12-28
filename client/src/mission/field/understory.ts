// The original herbarium and its ground layer share one set of planting rules. Positions and light belong to the
// patch of ground. Revisiting a tile or cutting a crater cannot turn every blade or change the next random roll.
import { flora, species } from './kit.ts';
import type { G, Picture, Point } from '../render/g.ts';
import { arches } from './arches.ts';
import { crownStart } from '../render/foliage.ts';
import { surfacePass } from '../render/roadFilm.ts';
import { FINISH } from '../render/geometry.ts';

/** One page of ground cover. Each set of four rows is living, dry, Axis and frost, as seen from the side. */
export const understory: Picture[] = [];
export const aspects = [
  1.582, 0.889, 1.62, 1.354, 1.734, 0.916, 1.621, 1.337, 1.71, 0.906, 1.472, 1.335, 1.762, 0.806, 1.624, 1.321, 2.747,
  0.852, 1.497, 2.515, 2.633, 0.793, 1.347, 2.299, 2.644, 0.722, 1.251, 2.198, 2.596, 0.745, 1.37, 2.62,
] as const;

/** Independent of the layout and the weather clock. */
function variation(x: number, z: number, kind: number) {
  let v =
    Math.imul(Math.round(x * 127), 1664525) ^ Math.imul(Math.round(z * 127), 1013904223) ^ Math.imul(kind, 2246822519);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  return (v ^ (v >>> 15)) >>> 0;
}

type Planting = Pick<G, 'sprite'> & Partial<Pick<G, 'contact'>>;

/** Small pressure shadows use the soft sole pass. Both axes are equal and the tilt comes from the terrain,
 *  so turning the eye or rebuilding the cache from a different bearing cannot slide the shadow. */
function contact(
  g: Partial<Pick<G, 'contact'>>,
  x: number,
  y: number,
  z: number,
  r: number,
  dx: number,
  dz: number,
  detail: 'blade' | 'chip',
) {
  const radius = Math.min(0.165, r);
  g.contact?.(
    x,
    y + 0.004,
    z,
    radius,
    radius,
    detail === 'chip' ? 0.55 : 0.435,
    undefined,
    (u, v) => (u - x) * dx + (v - z) * dz,
    detail,
  );
}

/** Set an original arch, reed, bracken or sedge at the height of the triangle that carries it. */
export function plant(
  g: Planting,
  kind: number,
  x: number,
  y: number,
  z: number,
  h: number,
  tint = 0xffffff,
  dx = 0,
  dz = 0,
) {
  const image = flora[kind];
  if (!image) return;
  const rect = species[kind]!.rect,
    key = variation(x, z, kind);
  const w = ((h * rect[2]) / rect[3]) * (0.93 + (key & 31) * 0.0045);
  const inset = kind % 4 === 3 ? 0.095 : kind % 4 === 0 ? 0.03 : 0.052;
  if (surfacePass && kind === 0 && h >= 3.4) {
    const canopy = arches(image);
    if (canopy) {
      const slot = (key >>> 8) & 3;
      const breadth = slot === 1 ? 0.75 : slot === 2 ? 1.04 : slot === 3 ? 0.9 : 1;
      g.sprite(canopy, x, y - h * inset, z, w * breadth, h, undefined, {
        tint,
        mirror: !!(key & 32),
        dx,
        dz,
        cell: crownStart + slot,
      });
      return;
    }
  }
  g.sprite(image, x, y - h * inset, z, w, h, undefined, { tint, mirror: !!(key & 32), dx, dz });
}

/** A second, finer stand of blades, seed wands and twigs breaks up the low broad leaves. */
export function sprig(
  g: Planting,
  kind: number,
  x: number,
  y: number,
  z: number,
  h: number,
  tint = 0xffffff,
  dx = 0,
  dz = 0,
) {
  const image = understory[0];
  if (!image) return;
  const key = variation(x, z, kind);
  const cell = kind + ((key & 255) < (kind % 4 === 0 ? 185 : 106) ? 16 : 0);
  const w = h * aspects[cell]! * (0.9 + ((key >>> 8) & 31) * 0.0065);
  contact(g, x, y, z, w * 0.46, dx, dz, 'blade');
  g.sprite(image, x, y - h * 0.09, z, w, h, undefined, { tint, mirror: !!(key & 8192), cell, dx, dz });
}

/** A low chip with four facets, its broad foot sunk into the grade. The field lights the faces with the same
 *  finish as its exposed bedrock. No collision or body is registered for a pebble. */
export function scree(
  g: Pick<G, 'tri'> & Partial<Pick<G, 'contact'>>,
  x: number,
  y: number,
  z: number,
  width: number,
  colour: number,
  seed: number,
  dx = 0,
  dz = 0,
) {
  const key = variation(x, z, seed);
  const angle = key * 0.000001,
    u = Math.cos(angle) * width,
    v = Math.sin(angle) * width;
  const pt = (a: number, b: number, rise: number): Point => [
    x + a * u - b * v,
    y + width * rise + (a * u - b * v) * dx + (a * v + b * u) * dz,
    z + a * v + b * u,
  ];
  // A flake of shale, a narrow splinter, a blunt chip or an angular fragment. Both the buried corners and
  // the ridge are shared by the four faces. Shifting the crest breaks up the regular pyramid silhouette.
  const kind = (key >>> 12) & 3;
  const flake = kind === 0,
    spur = kind === 1,
    blunt = kind === 2;
  const r = (spur ? 0.145 : flake ? 0.35 : 0.25) + 0.012 * (key & 15);
  const taper = ((key >>> 20) & 15) / 15;
  const a = pt(-0.53 - 0.12 * taper, -r * (0.72 + 0.39 * taper), -0.078),
    b = pt(blunt ? -0.56 : -0.22 - 0.2 * taper, r, -0.09 - 0.075 * taper),
    c = pt(0.56, r * (blunt ? 1 : 0.83 - 0.54 * taper), -0.11),
    d = pt(0.18 + 0.32 * taper, -r * (1.06 - 0.31 * taper), -0.123);
  const rise = (flake ? 0.13 : spur ? 0.21 : blunt ? 0.24 : 0.315) + 0.009 * ((key >>> 8) & 15);
  const cap = pt(-0.245 + 0.029 * ((key >>> 4) & 15), r * (0.45 - taper), rise);
  const bed = (FINISH.stone << 24) | (colour & 0xffffff);
  const sink = width * (rise + 0.085);
  contact(g, x, y, z, width * (spur ? 0.41 : 0.59), dx, dz, 'chip');
  g.tri(a, b, cap, bed, sink);
  g.tri(b, c, cap, bed, sink);
  g.tri(c, d, cap, bed, sink);
  g.tri(d, a, cap, bed, sink);
}
