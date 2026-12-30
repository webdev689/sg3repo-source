// The part of the Deep Reach wreck behind the split. Built once in Raum's static batch.
import { liveryOf } from '../../platform/liveries.ts';
import { commandHull } from '../keel/commandHull.ts';
import type { G, Point } from '../render/g.ts';
import { abyss, brass, plate, verdigris } from '../wreck/insignia.ts';
import { atan2, lerpPoint, pick, R } from './kit.ts';

const soot = '#151c24',
  steel = '#445968',
  cold = '#080c11';
const scale = 108 / 32;
const primer = liveryOf(0);

/** +X at the bow becomes −Z. Follow the lean and the drift of the stranded frame.
 * The two large drive rims land at the original end of the 108 m wreck, z = 22. */
export function stranded([forward, up, across]: Point): Point {
  const z = -32 - scale * forward;
  const x = across * scale;
  return [x + 0.044 * (z + 86), 10.5 + 0.06 * (z + 28) + 0.057 * x + scale * up, z];
}

/** Every Yard finish has the same sections. Strip the paint and close the windows
 * and drive apertures before applying the wreck's own Deep Reach stripes. */
function finish(color: string, lit = false) {
  if (lit) return cold;
  if (color === primer.paint) return verdigris;
  if (color === primer.stripe) return brass;
  const value = parseInt(color.slice(3, 5), 16);
  return value < 50 ? soot : value < 85 ? abyss : value < 107 ? plate : steel;
}

export function afterbody(g: G, split: Point[]) {
  const hull = commandHull(0);
  // By place: the bay repeats two corners of the joint, and the rim takes each once.
  const vertices = [...new Map(hull.faces.flatMap(({ a, b, c }) => [a, b, c]).map((v) => [v.join(), v])).values()];
  // The first complete station aft of amidships. The bay and the cabin forward of this
  // joint are gone. Order the corners from the port chine over the crown to starboard.
  const cut = Math.max(...vertices.map(([x]) => (x < 0 ? x : -Infinity)));
  const rim = vertices
    .filter(([x]) => x === cut)
    .sort((a, b) => atan2(a[2], a[1]) - atan2(b[2], b[1]))
    .map(stranded);
  rim.splice(4, 0, lerpPoint(rim[3]!, rim[4]!, 0.5));
  for (let i = 0; i < 8; i++) {
    g.quad(split[i]!, split[i + 1]!, rim[i + 1]!, rim[i]!, i % 2 ? abyss : soot);
    g.rod(rim[i]!, rim[i + 1]!, 0.13, i === 2 || i === 5 ? brass : steel, 5);
  }

  // Each side retains six peeled strakes. Reuse the six wear samples of each lost
  // panel so the next call to the field generator still draws the same breach.
  for (const side of [-1, 1]) {
    const i = side < 0 ? 1 : 7;
    const edge = (points: Point[], t: number) => lerpPoint(points[i]!, points[i - side]!, t);
    for (let j = 0; j < 6; j++) {
      const u = (j + R(0.1, 0.25)) / 6,
        v = u + R(0.4, 0.65) / 6;
      const span = R(0.44, 0.93),
        curl = side * R(0.47, 1.62),
        drop = R(-0.74, 0.39);
      const tip = (t: number): Point => {
        const [x, y, z] = lerpPoint(edge(split, t), edge(rim, t), span);
        return [x + curl, y + drop, z];
      };
      g.quad(edge(split, u), edge(split, v), tip(v), tip(u), pick([steel, plate, plate, abyss]));
      g.rod(edge(split, u), tip(u), 0.067, j === 4 ? brass : soot, 4);
    }
  }
  // The suspended bay straddles the break. Remove its last skirt with the floor.
  const bay = Math.min(...vertices.map((v) => v[1]));
  for (const { a, b, c, color, lit } of hull.faces) {
    if (Math.max(a[0], b[0], c[0]) > cut || Math.min(a[1], b[1], c[1]) === bay) continue;
    g.tri(stranded(a), stranded(b), stranded(c), finish(color, lit));
  }
  for (const {
    at: [x, y, z],
    radius,
  } of hull.engines) {
    const along = (k: number) => stranded([x - k * radius, y, z]);
    g.rod(along(0.1), along(0.26), radius * scale * 0.73, steel, 12);
    g.rod(along(0.23), along(0.28), radius * scale * 0.57, cold, 12);
  }
  // Use the actual glasshouse roof and the starboard plate for the snapped array and seal.
  const top = Math.max(...vertices.map((v) => v[1]));
  const roof = vertices.filter((v) => v[1] === top);
  const centre: [number, number, number] = [0, top, 0];
  for (const [x, , z] of roof) {
    centre[0] += x / roof.length;
    centre[2] += z / roof.length;
  }
  return {
    mast: stranded(centre),
    width: rim[6]![0] - 0.044 * (rim[6]![2] + 86),
  };
}
