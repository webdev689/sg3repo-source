// A snow shed belongs where a cut crosses a slope. Keep its stone flanks off every other road and doorway.
import { distance, type XZ } from './land.ts';
import type { Road, Station } from './layout.ts';

export function coveredPasses(
  roads: Road[],
  tracks: (XZ & { access: XZ })[],
  raw: (x: number, z: number) => number,
  shelter = true,
) {
  const bores = underRidge(roads, tracks, raw);
  if (bores.length || !shelter) return bores;
  let score = -Infinity;
  let tunnel: Station[] = [];
  for (const road of roads) {
    if (road.minor || road.street) continue;
    const { line } = road;
    // Keep the portals clear of the approaches. A narrow cut gets a shorter
    // shelter, a long exposed crossing can carry its hillside farther.
    for (const count of [22, 28, 34])
      for (let i = 10; i + count + 9 < line.length; i += 3) {
        const a = line[i]!,
          b = line[i + count - 1]!,
          mid = line[i + count / 2]!;
        const chord = distance(a, b),
          runLength = (count - 1) * 4;
        if (chord < runLength * 0.95 || tracks.some((h) => distance(h.access, mid) < runLength / 2 + 39)) continue;
        const run = line.slice(i, i + count);
        if (run.some((p) => p.bridge || raw(p.x, p.z) <= 0)) continue;
        let cover = 0;
        for (let j = 2; j < run.length; j += 5) {
          const p = run[j]!,
            x = (25 * (b.z - a.z)) / chord,
            z = (25 * (a.x - b.x)) / chord;
          const side = Math.max(raw(p.x + x, p.z + z), raw(p.x - x, p.z - z));
          cover += Math.min(18, side - p.y) + Math.min(12, raw(p.x, p.z) - p.y);
        }
        const value = cover + 4 * (chord - runLength) - Math.abs(count - 28) * 1.7;
        if (value <= score) continue;
        const clash = roads.some(
          (other) =>
            other !== road &&
            other.line.some(
              (q) =>
                Math.abs(q.x - mid.x) < 102 &&
                Math.abs(q.z - mid.z) < 102 &&
                run.some((p, k) => k % 3 === 0 && distance(p, q) < 40),
            ),
        );
        if (!clash) {
          score = value;
          tunnel = run;
        }
      }
  }
  return tunnel.length ? [tunnel] : [];
}

export function nearPass(op: { tunnel: Station[]; otherPasses?: Station[][] }, p: XZ, radius: number) {
  const near = (q: Station) => Math.abs(q.x - p.x) < radius && distance(q, p) < radius;
  return op.tunnel.some(near) || !!op.otherPasses?.some((pass) => pass.some(near));
}

// The cut is only the walkable lower surface. On a sustained deep crossing, carry
// the actual ridge back over that surface, starting and ending at its rock faces.
// Reject a bore that encloses a road mouth, a yard or a tight inside curve.
function underRidge(roads: Road[], tracks: (XZ & { access: XZ })[], raw: (x: number, z: number) => number) {
  const candidates: { line: Station[]; merit: number; high: number }[] = [];
  for (const road of roads) {
    if (road.minor || road.street) continue;
    const line = road.line;
    // A single failing portal station shortens the tunnel. It must not
    // discard hundreds of metres of continuous safe wall farther in.
    let first = -1,
      merit = 0,
      high = 0;
    for (let i = 11; i <= line.length - 11; i++) {
      const p = line[i]!;
      const depth = raw(p.x, p.z) - p.y;
      if (i < line.length - 11 && !p.bridge && depth > 9.8) {
        const prev = line[i - 1]!,
          next = line[i + 1]!,
          k = 9 / distance(prev, next);
        const x = (next.z - prev.z) * k,
          z = (prev.x - next.x) * k;
        const cosine =
          ((next.x - p.x) * (p.x - prev.x) + (next.z - p.z) * (p.z - prev.z)) / (distance(prev, p) * distance(p, next));
        if (
          cosine > 0.992 &&
          Math.min(raw(p.x + x, p.z + z), raw(p.x - x, p.z - z)) > p.y + 5 &&
          !tracks.some((h) => distance(h.access, p) < 37)
        ) {
          if (first < 0) first = i;
          high = Math.max(high, depth);
          merit += depth - 9.8;
          continue;
        }
      }
      if (first >= 0 && i - first >= 13 && high >= 16) {
        const tube = line.slice(first, i);
        const clash = roads.some(
          (other) =>
            other !== road &&
            other.line.some((q) => tube.some((at) => Math.abs(q.x - at.x) < 43 && distance(q, at) < 43)),
        );
        if (!clash) candidates.push({ line: tube, high, merit });
      }
      first = -1;
      high = merit = 0;
    }
  }
  // The survey follows the largest continuous cut. A second, steeper ridge
  // can be hundreds of metres away. Give it its own two mouths and contacts.
  candidates.sort((a, b) => b.merit - a.merit);
  const primary = candidates.shift();
  if (!primary) return [];
  const chosen = [primary.line];
  // At four-metre stations this bounds the extra lining to 256 m per district.
  let budget = 64;
  for (const { line, high } of candidates.sort((a, b) => b.high - a.high)) {
    if (high <= 30) break;
    if (line.length > budget) continue;
    chosen.push(line);
    budget -= line.length;
  }
  for (const tube of chosen)
    for (const [j, p] of tube.entries()) {
      // Join the fixed portal lintel over three panels. Beyond that the
      // crown follows the measured ridge even on a narrow, steep outcrop.
      const taper = Math.min(1, j / 3, (tube.length - 1 - j) / 3);
      p.roof = 10 + taper * Math.max(0, raw(p.x, p.z) - p.y - 11);
    }
  return chosen;
}
