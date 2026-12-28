// A route has to carry both shoulders, the banks, the entries to the sites and
// the foundations. Compare them before spending a four-metre grid on a district.
import { sm } from '../field/kit.ts';
import type { Node, Operation, Road } from './layout.ts';
import { step } from './land.ts';

type Height = (x: number, z: number) => number;

/** Put unavoidable changes on both approaches. Lowering only the high end of
 * every climb can turn an entire ridge town into a trench. Gates stay fixed. */
export function junctionLevels(nodes: Node[], links: [number, number][], gate: number) {
  const bounds = links.map(([from, to]) => {
    const a = nodes[from]!,
      b = nodes[to]!;
    return { a, b, rise: (Math.hypot(a.x - b.x, a.z - b.z) - 65) * 0.137, fixed: to >= gate };
  });
  for (let cycle = 0; cycle < nodes.length * 3; cycle++) {
    let changed = false;
    for (const { a, b, rise, fixed } of bounds) {
      const diff = a.y - b.y,
        excess = Math.abs(diff) - rise;
      if (excess < 0.0001) continue;
      const share = Math.sign(diff) * excess * (fixed ? 1 : 0.5);
      a.y -= share;
      if (!fixed) b.y += share;
      changed = true;
    }
    if (!changed) break;
  }
}

/** The same graded core and exposed banks used by earthworks, sampled every
 * third station before committing to a plan. The channel stays under a span. */
export function estimate(roads: Road[], sites: Node[], raw: Height) {
  let peak = 0,
    area = 0,
    moved = 0,
    squares = 0,
    severe = 0,
    deep = 0;
  function add(depth: number, metres: number) {
    const cut = Math.abs(depth);
    peak = Math.max(peak, cut);
    area += metres;
    moved += cut * metres;
    squares += cut * cut * metres;
    if (cut > 10) severe += metres;
    if (cut > 20) deep += metres;
  }
  let crossings = 0;
  for (const { line, minor } of roads) {
    const first = line.findIndex((v) => v.bridge),
      last = line.findLastIndex((v) => v.bridge);
    if (first >= 0) crossings++;
    for (let i = 0; i < line.length; i += 3) {
      const p = line[i]!,
        a = line[i - 1] ?? p,
        b = line[i + 1] ?? p;
      const scale = 10 / Math.hypot(b.x - a.x, b.z - a.z);
      const dx = (b.z - a.z) * scale,
        dz = (a.x - b.x) * scale;
      for (let j = -3; j <= 3; j++) {
        const cut = raw(p.x + j * dx, p.z + j * dz) - p.y + 0.22;
        const open = p.bridge && cut < 0 ? sm((Math.min(i - first, last - i) * step - 6) / 11) : 0;
        const weight = Math.abs(j) <= 1 ? 1 : Math.abs(j) === 2 ? (minor ? 0.5 : 0.66) : 0.14;
        add(cut * weight * (1 - open), 3 * step * 10);
      }
    }
  }
  for (const p of sites) {
    for (let j = -4; j <= 4; j++)
      for (let k = -4; k <= 4; k++) {
        const offset = Math.hypot(j, k) * 12;
        if (offset > 55) continue;
        add((raw(p.x + 12 * j, p.z + 12 * k) - p.y) * (1 - sm((offset - 37) / 24)), 144);
      }
  }
  const mean = area ? moved / area : 0,
    rms = area ? Math.sqrt(squares / area) : 0;
  // Account for both total displacement and displacement per metre of route.
  // A short network of very deep cuttings is just as invasive as a long one.
  const cost =
    peak * 0.56 + 2.7 * rms + 2.4 * mean + 0.00032 * severe + deep * 0.002 + moved * 0.000002 + 1.8 * crossings;
  return { cost, peak, mean, crossings, deep };
}

/** Sampled footprint (square metres) and volume (cubic metres). One full cell per
 * interior sample, with the outer edge split between its two neighbouring maps. */
export function earthworkTotals(op: Pick<Operation, 'heights' | 'radius' | 'raw'>) {
  const width = Math.sqrt(op.heights.length);
  let cut = 0,
    fill = 0,
    excavated = 0,
    raised = 0,
    disturbed = 0,
    severe = 0,
    deep = 0;
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const diff = op.heights[j * width + i]! - op.raw(i * step - op.radius, j * step - op.radius);
      const area = step * step * (i === 0 || i === width - 1 ? 0.5 : 1) * (j === 0 || j === width - 1 ? 0.5 : 1);
      cut = Math.max(cut, -diff);
      fill = Math.max(fill, diff);
      if (diff > 0) raised += diff * area;
      else excavated -= diff * area;
      if (Math.abs(diff) > 1) disturbed += area;
      if (Math.abs(diff) > 10) severe += area;
      if (Math.abs(diff) > 20) deep += area;
    }
  return { cut, fill, excavated, raised, disturbed, severe, deep };
}
