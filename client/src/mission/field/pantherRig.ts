// The approved v13 Valley rig. Expand the packed exterior once, with its
// original light bake. Wheels, traversing mount and barrel use separate poses.
import { artAt } from '../../platform/art.ts';
import type { G, Model, Picture, Point, Wear } from '../render/g.ts';
import { armour } from './armour.ts';
import { cos, sin, type V } from './kit.ts';

const parts = ['hull', 'turret', 'barrel', 'fl', 'fr', 'rl', 'rr'] as const;
type Part = (typeof parts)[number];
export type PantherRig = Record<Part, Model>;
/** The light of a lamp's or a display's own vertices, which no other vertex of a vehicle has. */
export const LAMP = 1.08;

/** A packed vehicle's moving parts, each a model of its own on the one `texture`. */
export function decodeVehicle<P extends string>(
  name: string,
  mark: number,
  parts: readonly P[],
  data: ArrayBuffer,
  texture: Picture,
): Record<P, Model> {
  const view = new DataView(data);
  const head = 8 + parts.length * 4;
  if (data.byteLength < head || view.getUint32(0) !== mark) throw new Error('Expected ' + name);
  const count = view.getUint32(4, true);
  let at = head + count * 14;
  const rig = {} as Record<P, Model>;
  for (const [i, id] of parts.entries()) {
    const n = view.getUint32(8 + i * 4, true);
    if (!n || n % 3 || at + n * 2 > data.byteLength) throw new Error('Invalid ' + name + ' ' + id);
    const vertices = new Float32Array(n * 8);
    for (let j = 0; j < vertices.length; j += 8, at += 2) {
      const ix = view.getUint16(at, true);
      if (ix >= count) throw new Error('Invalid ' + name + ' index');
      const pos = head + ix * 14;
      const kind = view.getUint8(pos + 13);
      for (let k = 0; k < 3; k++) vertices[j + k] = view.getInt16(pos + 2 * k, true) * 0.0001;
      if (kind === 2) {
        // Continuous smoked glass, reflecting the brighter horizon above the sill.
        const f = 0.5 + (vertices[j + 1]! - 1.48) * 1.12;
        vertices[j + 3] = 0.125 * f;
        vertices[j + 4] = 0.205 * f;
        vertices[j + 5] = 0.245 * f;
      } else {
        for (let k = 0; k < 3; k++) vertices[j + 3 + k] = kind === 1 ? LAMP : view.getUint8(pos + 10 + k) / 115;
        vertices[j + 6] = view.getUint16(pos + 6, true) / 65535;
        vertices[j + 7] = view.getUint16(pos + 8, true) / 65535;
      }
    }
    rig[id] = { vertices, texture };
  }
  if (at !== data.byteLength) throw new Error('Unexpected ' + name + ' data');
  return rig;
}

export const decodePanther = (data: ArrayBuffer, texture: Picture): PantherRig =>
  decodeVehicle('Panther v13', 0x504e3133, parts, data, texture);

export async function loadPanther(): Promise<PantherRig> {
  const [texture, hull] = await Promise.all([armour(), fetch(artAt('mission/field/panther'))]);
  if (!hull.ok) throw new Error('Panther exterior missing');
  return decodePanther(await hull.arrayBuffer(), texture);
}

/** What a vehicle draws itself with: the field's renderer, or whatever makes a still model of it. */
export type Drawer = Pick<G, 'model' | 'quad'>;
export type Axes = readonly [Point, Point, Point];
const origin: Point = [0, 0, 0];
export function turn(a: number): Axes {
  const c = cos(a),
    s = sin(a);
  return [
    [c, 0, s],
    [0, 1, 0],
    [-s, 0, c],
  ];
}
export function tilt(a: number): Axes {
  const c = cos(a),
    s = sin(a);
  return [
    [1, 0, 0],
    [0, c, s],
    [0, -s, c],
  ];
}
export function bank(a: number): Axes {
  const c = cos(a),
    s = sin(a);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
}
export function move(m: Axes, v: Point, base: Point = origin): V {
  const [x, y, z] = m;
  return [
    base[0] + v[0] * x[0] + v[1] * y[0] + v[2] * z[0],
    base[1] + v[0] * x[1] + v[1] * y[1] + v[2] * z[1],
    base[2] + v[0] * x[2] + v[1] * y[2] + v[2] * z[2],
  ];
}
export function compose(a: Axes, b: Axes): Axes {
  return [move(a, b[0]), move(a, b[1]), move(a, b[2])];
}
export function place(
  g: Drawer,
  mesh: Model,
  axes: Axes,
  where: Point,
  tint: Point,
  pivot: Point = origin,
  wear?: Wear,
) {
  const shift = move(axes, pivot);
  g.model(mesh, ...axes, [where[0] - shift[0], where[1] - shift[1], where[2] - shift[2]], tint, wear);
}
