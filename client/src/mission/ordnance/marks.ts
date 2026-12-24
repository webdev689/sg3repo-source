// What a strike leaves on walls: bullet holes, and soot where fire clung. Each goes once what it is on has fallen.
import type { Field } from '../scene/frame.ts';
import { abs, along, type Brush, cos, cross, hypot, mul, norm, sin, type STYLE, UP, type V } from './kit.ts';

interface Mark {
  at: V;
  face: V;
  size: number;
  born: number;
  seed: number;
  style: typeof STYLE.soot | typeof STYLE.hole;
  /** The solid it is on, by its place among the ground's own; none for a cliff. */
  on: number;
}
const MOST = 160;
const SEEN = 70;

/** The solid whose side `at` lies on, or none. */
function under(solids: Field['solids'], [x, , z]: V): number {
  let best = -1;
  let least = 0.6;
  for (let i = 0; i < solids.length; i++) {
    const p = solids[i]!;
    const [u, v] = [x - p.x, z - p.z];
    if (abs(u) + abs(v) > p.w + p.d + 2) continue;
    const [c, s] = [cos(p.yaw), sin(p.yaw)];
    const out = hypot(Math.max(0, abs(u * c - v * s) - p.w / 2), Math.max(0, abs(u * s + v * c) - p.d / 2));
    if (out < least) [best, least] = [i, out];
  }
  return best;
}

export class Marks {
  private marks: Mark[] = [];
  reset(): void {
    this.marks = [];
  }
  add(mark: Omit<Mark, 'on'>, field: Field | undefined): void {
    const on = field ? under(field.solids, mark.at) : -1;
    if (on >= 0 && !field?.stands(on)) return;
    this.marks.push({ ...mark, on });
    if (this.marks.length > MOST) this.marks.shift();
  }
  draw(brush: Brush, field: Field | undefined, time: number): void {
    if (field) this.marks = this.marks.filter(({ on }) => on < 0 || field.stands(on));
    for (const { at, face, size, born, seed, style } of this.marks) {
      const far = brush.depth(at);
      if (far < 0 || far > SEEN) continue;
      const x = norm(cross(abs(face[1]) > 0.8 ? [1, 0, 0] : UP, face));
      const y = cross(face, x);
      brush.quad(along(at, face, 0.02), mul(x, size), mul(y, size), [1, 1, 1], 1, style, seed, time - born);
    }
  }
}
