// The same surface marks follow the range, small arms and heavy ordnance. Once a support
// falls, its scars fall with it, even if it comes back under a later repair.
import type { Field } from '../scene/frame.ts';
import type { Run } from '../run.ts';
import type { FieldG, G } from '../render/g.ts';
import { solidsAt } from '../scene/deckContact.ts';
import { abs, along, Brush, cos, cross, dot, min, mul, norm, sin, STYLE, sub, UP, type V } from './kit.ts';

type Supports = Pick<Field, 'solids' | 'stands'>;
type Solid = Field['solids'][number];
export type Material = 'metal' | 'stone' | 'glass' | 'crate';
export type StrikePoint = { at: V; size: number; born: number; seed: number };
type Surface = {
  face: V;
  material: Material;
  valid?: (run: Run) => boolean;
  on?: { id: number; part: Solid };
};
type Mark = StrikePoint & Surface & { pattern: typeof STYLE.soot | typeof STYLE.hole };
const MOST = 160;
const SEEN = 70;
const skin = { metal: 0, stone: 1, glass: 2, crate: 3 } as const;
const tolerance = 0.003;

/** Find the face in the very same local axes as the room. A floor or a window
 *  upstairs can occupy the same footprint as a standing wall downstairs. */
export function boxFace(p: Solid, [x, y, z]: V, limit = tolerance) {
  const [c, s] = [cos(p.yaw), sin(p.yaw)];
  const u = (x - p.x) * c - (z - p.z) * s;
  const v = (x - p.x) * s + (z - p.z) * c;
  const gx = p.w / 2 - abs(u),
    gz = p.d / 2 - abs(v);
  if (gx < -limit || gz < -limit) return;
  // On a flight the collision slab is 16 cm thick along world Y (field/stair.rs).
  const slope = ((p.stair ?? 0) * p.h) / p.d;
  const h = y - p.y - slope * v + (p.stair ? 0.08 : 0);
  const gy = (p.stair ? 0.08 : p.h / 2) - abs(h);
  if (gy < -limit) return;
  const gap = min(abs(gx), abs(gy), abs(gz));
  if (gap > limit) return;
  const side = (n: number) => (n < 0 ? -1 : 1);
  const face = (axis: V, sign: number, edge: number) => ({ face: mul(axis, side(sign)), gap, edge });
  if (abs(gy) === gap) return face(norm([-slope * s, 1, -slope * c]), h, min(gx, gz));
  if (abs(gx) === gap) return face([c, 0, -s], u, min(gy, gz));
  return face([s, 0, c], v, min(gx, gy));
}

function substance(p: Solid): Material {
  if (p.glass) return 'glass';
  if (p.loose) return ['case', 'bed', 'table', 'stall'].includes(p.loose) ? 'crate' : 'metal';
  if (p.kind === 'rail' || p.built?.make.metal || p.storage) return 'metal';
  return 'stone';
}

function contact(field: Supports, at: V, normal?: V) {
  let closest;
  let standing = false;
  for (const id of solidsAt(field.solids, at[0], at[2])) {
    const part = field.solids[id];
    if (!part) continue;
    const found = boxFace(part, at, normal ? 0.035 : tolerance);
    if (!found || (normal && dot(found.face, normal) < 0.7)) continue;
    const live = field.stands(id);
    if (standing && !live) continue;
    if (
      !closest ||
      (live && !standing) ||
      found.gap < closest.gap ||
      (found.gap === closest.gap && found.edge >= closest.edge)
    ) {
      closest = { ...found, on: { id, part }, material: substance(part) };
      standing = live;
    }
  }
  return closest;
}

/** The width of the mark cannot exceed the support near a seam. */
export function clipped(size: number, edge: number) {
  return min(size, Math.max(0, edge) * 0.98);
}

/** The renderer provides this layer lazily in the intro and practice hall. */
export function surfaceBrush(g: G & Partial<Pick<FieldG, 'cards' | 'strikes'>>) {
  const layer = g.strikes ?? g.cards?.();
  return layer?.view && layer.dust ? new Brush(layer) : undefined;
}

export class Marks {
  private marks: Mark[] = [];
  reset(): void {
    this.marks.length = 0;
  }
  get count() {
    return this.marks.length;
  }
  private keep(mark: Mark) {
    if (mark.size < 0.004) return;
    this.marks.push(mark);
    if (this.marks.length > MOST) this.marks.shift();
  }
  /** An ordnance event already has a true normal, including on exposed cliffs or paving. */
  add(mark: StrikePoint & Pick<Mark, 'face' | 'pattern'>, field: Supports | undefined): void {
    const surface = field && contact(field, mark.at, mark.face);
    if (!surface) this.keep({ ...mark, material: 'stone' });
    else if (field!.stands(surface.on.id)) this.keep({ ...mark, ...surface, size: clipped(mark.size, surface.edge) });
  }
  /** A rifle trace may end on armour or a vehicle. Only a measured structure takes a stationary hole. */
  hit(mark: StrikePoint, field: Supports, index?: number) {
    const part = index === undefined ? undefined : field.solids[index];
    const exact = part && boxFace(part, mark.at);
    const surface =
      exact && part && index !== undefined && field.stands(index)
        ? { ...exact, material: substance(part), on: { id: index, part } }
        : contact(field, mark.at);
    if (surface && field.stands(surface.on.id))
      this.hole({ ...mark, ...surface, size: clipped(mark.size, surface.edge) });
  }
  hole(mark: StrikePoint & Surface) {
    this.keep({ ...mark, pattern: STYLE.hole });
  }
  draw(brush: Brush, field: Supports | undefined, time: number, steady = false, run?: Run): void {
    let n = 0;
    for (const mark of this.marks) {
      const { at, face, size, born, seed, pattern, material, on, valid } = mark;
      if (on) {
        if (!field) continue;
        // Appended breach pieces may be rebuilt or renumbered by a later
        // opening. Rebind only the identical piece, never the empty air behind it.
        if (field.solids[on.id] !== on.part) {
          const old = on.part;
          if (old.id === undefined) continue;
          const index = solidsAt(field.solids, at[0], at[2]).find((i) => {
            const p = field.solids[i];
            return (
              !!p &&
              p.id === old.id &&
              p.x === old.x &&
              p.y === old.y &&
              p.z === old.z &&
              p.w === old.w &&
              p.h === old.h &&
              p.d === old.d &&
              p.yaw === old.yaw
            );
          });
          if (index === undefined) continue;
          on.id = index;
          on.part = field.solids[index]!;
        }
        if (!field.stands(on.id)) continue;
      }
      if (valid && (!run || !valid(run))) continue;
      this.marks[n++] = mark;
      const far = brush.depth(at);
      if (born > time || far < 0 || far > SEEN || dot(face, sub(brush.layer.view.eye, at)) <= 0) continue;
      const x = norm(cross(abs(face[1]) > 0.8 ? [1, 0, 0] : UP, face));
      const y = cross(face, x);
      brush.quad(
        along(at, face, 0.009),
        mul(x, size),
        mul(y, size),
        [skin[material], 0, 0],
        1,
        pattern,
        seed,
        steady ? 30 : time - born,
      );
    }
    this.marks.length = n;
  }
}
