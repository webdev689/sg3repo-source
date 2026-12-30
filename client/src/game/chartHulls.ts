// The chart, bridge plate and contact pings share a single bow-up silhouette. The chart
// tints the triangles and the plate fills the same outline once on its small canvas.
import { factions } from '../../../shared/crew/portrait.ts';
import type { Fleet } from '../../../shared/war/fleet.ts';
import { capitalHull, type CapitalHull, type Point } from '../gpu/capitalHulls.ts';
import { commandHull } from '../mission/keel/commandHull.ts';
import type { XY } from './conquestTypes.ts';

interface Profile {
  outline: readonly XY[];
  triangles: readonly XY[];
}

const flagships = factions.map((who) => 'icon-ship-' + who);
const profiles = new Map<string, Profile>();

/** Only an intact command berth represents a capital. The escorts never change hulls to take its place. */
export function fleetIcon({ faction, hull }: Pick<Fleet, 'faction' | 'hull'>): string | undefined {
  if (hull[0]! > 0) return flagships[factions.indexOf(faction)];
  return hull.some((integrity) => integrity > 0) ? 'icon-ship' : undefined;
}

// Trace the outer edges where the triangles cross each station. The four capitals read
// overhead. Turn the Keel on its side to keep the distinctive high bridge and cargo bay.
function project(hull: CapitalHull, across: 1 | 2): Profile {
  const left: XY[] = [],
    right: XY[] = [];
  for (let row = 0; row <= 16; row++) {
    // Look just inside the end caps so a single projecting aerial never sets the width.
    const station = Math.max(-15.5, Math.min(15.5, 16 - 2 * row));
    let low = Infinity,
      high = -Infinity;
    const edge = (start: Point, end: Point) => {
      if (station < Math.min(start[0], end[0]) || station >= Math.max(start[0], end[0])) return;
      const along = (station - start[0]) / (end[0] - start[0]);
      const span = start[across] + along * (end[across] - start[across]);
      low = Math.min(low, span);
      high = Math.max(high, span);
    };
    for (const face of hull.faces) {
      edge(face.a, face.b);
      edge(face.b, face.c);
      edge(face.c, face.a);
    }
    // Widen the beam uniformly so narrow craft stay legible at the smallest 11-pixel marker.
    const down = row / 16 - 0.5;
    left.push([low / 22, down]);
    right.push([high / 22, down]);
  }
  // Merge straight runs when every intervening corner moves less than a fifth of a pixel.
  const triangles: XY[] = [];
  const kept = [0];
  let from = 0;
  for (let next = 2; next <= left.length; next++) {
    const straight = (side: XY[]) => {
      const start = side[from]![0];
      const step = (side[next]![0] - start) / (next - from);
      for (let i = from + 1; i < next; i++) if (Math.abs(side[i]![0] - start - (i - from) * step) > 0.016) return false;
      return true;
    };
    if (next < left.length && straight(left) && straight(right)) continue;
    const end = next - 1;
    triangles.push(left[from]!, right[from]!, left[end]!, left[end]!, right[from]!, right[end]!);
    kept.push(end);
    from = end;
  }
  const outline = kept.map((i) => left[i]!).concat(kept.map((i) => right[i]!).reverse());
  return { outline, triangles };
}

/** The image key remains the chart's command. Ship markers never sample the atlas. */
export function chartHull(key: string): Profile | undefined {
  if (!key.startsWith('icon-ship')) return;
  const cached = profiles.get(key);
  if (cached) return cached;
  const index = flagships.indexOf(key);
  if (index === -1 && key !== 'icon-ship') return;
  const profile = index === -1 ? project(commandHull(0), 1) : project(capitalHull(index, true), 2);
  profiles.set(key, profile);
  return profile;
}
