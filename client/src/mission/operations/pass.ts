// A snow shed belongs where a cut crosses a slope. Keep its stone flanks off every other road and doorway.
import { distance, type XZ } from './land.ts';
import type { Road, Station } from './layout.ts';

export function coveredPass(roads: Road[], tracks: (XZ & { access: XZ })[], raw: (x: number, z: number) => number) {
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
  return tunnel;
}
