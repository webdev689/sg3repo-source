import { distance, random, gridOf, type XZ } from './land.ts';
import { band } from './terrainBands.ts';
import { surveyOffset } from './watershed.ts';
import type { Operation, Station } from './layout.ts';
import { gapTo, type Region, type Landmark } from './regions.ts';
import type { G, Point } from '../render/g.ts';
import { mix } from '../field/kit.ts';
import { groundMark } from './groundMark.ts';
import { roadWidth } from './highways.ts';
import { siteKit } from './siteKit.ts';

export const belts = [
  'Upland',
  'Flood meadow',
  'Old growth',
  'Exposed strata',
  'Field strips',
  'Lattice scar',
  'Colony yard',
  'Salt margin',
  'Frost line',
  'Cinder bed',
  'Dune field',
  'Conifer line',
  'Basalt fans',
  'Glass flats',
  'Scoured shelf',
] as const;
export const tint = [
  0, 0x6f8553, 0x355743, 0x565052, 0xb09859, 0x6c2c43, 0x655b4b, 0x83a68e, 0xc4d4dc, 0x472e2d, 0xd3a466, 0x50675d,
  0x634240, 0x873e55, 0x565f7d,
];
export function zones(op: Region) {
  const { extent, count } = gridOf(op);
  const result = new Uint8Array(count * count);
  const growth = op.landmarks.find((h) => h.kind === 'overrun')!,
    farm = op.landmarks.find((h) => h.kind === 'village')!;
  const { terrain, climate } = op.province;
  const sick = op.sites.find((h) => h.kind === 'siphon')!;
  const f = Math.sin(farm.angle),
    c = Math.cos(farm.angle);
  const { survey, n } = op.land;
  const patch = band(n, count, 131, 982),
    shade = band(n, count, 222, 641);
  for (let j = 0; j < count; j++) {
    const z = 4 * j - extent,
      patches = patch(z),
      shadows = shade(z),
      offset = survey ? surveyOffset(survey, count, j) : 0;
    for (let i = 0; i < count; i++) {
      const x = 4 * i - extent,
        k = i + count * j,
        y = op.heights[k]!,
        t = patches[i]!;
      // The same catchment that fed the trees before grading determines where the
      // meadow survives. A little local variation breaks the stands up along a bank.
      const shelter = shadows[i]! * 0.6 + 0.4 * t,
        roots = survey ? survey.soil[k + offset]! : (op.land.habitat?.(x, z) ?? shelter),
        moisture = mix(shelter, roots, 0.58);
      const slope =
        Math.abs(op.heights[k + (i < count - 1 ? 1 : -1)]! - y) +
        Math.abs(op.heights[k + (j < count - 1 ? count : -count)]! - y);
      const u = (x - farm.x) * c + (z - farm.z) * f,
        v = (z - farm.z) * c - (x - farm.x) * f;
      const infected =
        (x - growth.x) ** 2 + (z - growth.z) ** 2 < (105 + t * 135) ** 2 ||
        (x - sick.x) ** 2 + (z - sick.z) ** 2 < (58 + t * 84) ** 2;
      let code = 0;
      if (infected || (terrain === 'crystal' && moisture > 0.64)) code = 5;
      else if (
        (terrain === 'spore' || terrain === 'ocean') &&
        Math.abs(u) < 158 + 54 * t &&
        Math.abs(v) < 118 + 48 * moisture &&
        slope < 3.32 &&
        y > 2
      )
        code = 4;
      else if (terrain === 'frost' && y + 18 * t > 52) code = 8;
      else if (slope > 3.6) code = terrain === 'cinder' ? 12 : 3;
      else if (y < 6) code = climate === 'rain' ? 7 : terrain === 'cinder' ? 9 : 3;
      else if (climate === 'rain') {
        if (y < 19 && moisture > 0.35) code = 1;
        else if (moisture > 0.455 && y < 93) code = 2;
        else if (y > 72 && moisture > 0.4) code = 11;
      } else if (terrain === 'desert') code = shelter > 0.51 && roots < 0.33 ? 10 : 0;
      else if (terrain === 'cinder') code = t > 0.61 ? 9 : 12;
      else if (terrain === 'frost') code = moisture > 0.42 ? 11 : 3;
      else if (terrain === 'crystal') code = t > 0.57 ? 13 : 0;
      // What grows on a storm planet keeps to the hollows, out of the wind.
      else if (terrain === 'storm') code = moisture > 0.51 && y < 48 ? 11 : t > 0.5 ? 14 : 3;
      if (op.reserved[k]) code = 6;
      result[k] = code;
    }
  }
  return result;
}
export function coverAt(op: Operation, mask: Uint8Array, x: number, z: number) {
  const { extent, count } = gridOf(op);
  return belts[mask[Math.round((x + extent) / 4) + count * Math.round((z + extent) / 4)] ?? 0];
}
// A substation supplies the pressure works. Send the conductors over local
// crests and keep their supports off both the freight lane and the yard.
export function gridLink(g: G, op: Region) {
  const plant = op.landmarks.find((h) => h.kind === 'power')!;
  const works = op.sites.find((s) => s.kind === 'works')!;
  const a = { x: plant.x + 17 * Math.sin(plant.angle), z: plant.z - 17 * Math.cos(plant.angle), y: plant.y + 18 };
  const b = { x: works.x + 27 * Math.cos(works.angle), z: works.z + 27 * Math.sin(works.angle), y: works.y + 14 };
  // A city in the way takes the line in at its wall and sends it on from the far side.
  const city = op.landmarks.find((h) => h.city)?.city,
    steps = Math.ceil(distance(a, b) / 4);
  const inside = Array.from({ length: steps + 1 }, (_, i) => i / steps).filter(
    (t) => city && city.gap(mix(a.x, b.x, t), mix(a.z, b.z, t)) < 3,
  );
  if (!city || !inside.length) return conductors(g, op, a, b);
  const at = (t: number) => ({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), y: city.y + 17 });
  conductors(g, op, a, at(inside[0]!));
  conductors(g, op, at(inside.at(-1)!), b);
}
type Head = XZ & { y: number };
function conductors(g: G, op: Region, a: Head, b: Head) {
  const runs = Math.ceil(distance(a, b) / 45),
    towers = [a],
    yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const co = Math.cos(yaw),
    si = Math.sin(yaw);
  for (let i = 1; i < runs; i++) {
    const x = mix(a.x, b.x, i / runs),
      z = mix(a.z, b.z, i / runs),
      y = op.height(x, z);
    if (
      y <= 0 ||
      op.roadDistance(x, z) < 12 ||
      op.sites.some((s) => distance(s, { x, z }) < 37) ||
      op.landmarks.some((s) => gapTo(s, x, z) < 4)
    )
      continue;
    towers.push({ x, z, y: y + 17.6 });
  }
  towers.push(b);
  // Check all three conductors over crests and spans with a skipped pole.
  // Raising both endpoints keeps a straight path across a steep cutting.
  for (let i = 1; i < towers.length; i++) {
    const l = towers[i - 1]!,
      r = towers[i]!,
      length = distance(l, r),
      steps = Math.ceil(length / 3);
    let rise = 0;
    for (let j = 1; j < steps; j++) {
      const t = j / steps,
        x = mix(l.x, r.x, t),
        z = mix(l.z, r.z, t);
      const floor = Math.max(
        0,
        op.height(x, z),
        op.height(x + co * 2.55, z - si * 2.55),
        op.height(x - co * 2.55, z + si * 2.55),
      );
      rise = Math.max(rise, floor + 7 + 4 * t * (1 - t) * Math.min(3.4, length * 0.038) - mix(l.y, r.y, t));
    }
    l.y += rise;
    r.y += rise;
  }
  const foot = op.height(a.x, a.z);
  g.box(a.x, (foot + a.y) * 0.5, a.z, 0.57, a.y - foot, 0.57, 0x343637, yaw);
  g.box(a.x, a.y - 0.25, a.z, 6.32, 0.42, 0.43, 0x776857, yaw);
  for (let i = 1; i < towers.length; i++) {
    const start = towers[i - 1]!,
      end = towers[i]!;
    const top = op.height(end.x, end.z);
    g.box(end.x, (top + end.y) * 0.5 - 0.28, end.z, 0.57, end.y - top + 1, 0.57, 0x343637, yaw);
    g.box(end.x, end.y - 0.25, end.z, 6.32, 0.42, 0.43, 0x776857, yaw);
    for (const d of [-2.55, 0, 2.55]) {
      const wire = (t: number): Point => [
        mix(start.x, end.x, t) + co * d,
        mix(start.y, end.y, t) - Math.min(3.4, distance(start, end) * 0.038) * 4 * t * (1 - t),
        mix(start.z, end.z, t) - si * d,
      ];
      for (let j = 1; j <= 7; j++) g.rod(wire((j - 1) / 7), wire(j / 7), 0.047, 0x161c23, 3);
      g.box(end.x + co * d, end.y + 0.18, end.z - si * d, 0.25, 0.6, 0.25, 0x86aaa6);
    }
  }
}

export function plotDetail(g: G, op: Region, h: Landmark) {
  if (h.kind === 'platform' || h.city) return;
  gateposts(g, op, h);
  const span = distance(h, h.access),
    c = Math.cos(h.angle),
    s = Math.sin(h.angle);
  // The clipper resolves height at the actual mesh edges, including the
  // change of slope between the loading yard and the main road.
  const pt = (u: number, w: number): Point => [h.x + c * u - s * w, 0, h.z + s * u + c * w];
  const r = random(h.seed ^ 0x25910);
  const start = h.radius - 8;
  // The way in ends at the paving's edge: both lie on the same ground.
  const road = op.roads.find(({ line }) => line.includes(h.access)),
    paved = road ? roadWidth(op, road) : 0;
  const mark = (corners: Point[], colour: number, lift?: number) =>
    groundMark(g, op.height, corners, colour, lift, (p) => op.roadDistance(p.x, p.z) - paved);
  if (h.kind === 'mine' || h.kind === 'power') {
    const crushed = h.kind === 'mine',
      stone = crushed ? 0x756356 : 0x646566;
    // Haul trucks swing wide at the gate and again as they turn onto
    // the through road. Two pairs of tyre paths meet the existing paving.
    const flare = (w: number) => Math.max(0, 1 - Math.min(w - start, span - w) / 18) ** 2;
    const width = (w: number) => 4.1 + flare(w) * 2.1;
    for (let t = start; t < span; t += 6) {
      const v = Math.min(t + 6, span);
      mark(
        [pt(-width(t), t), pt(width(t), t), pt(width(v), v), pt(-width(v), v)],
        stone - (r() < 0.27 ? 0x040404 : 0),
        0.004,
      );
      for (const lane of [-1, 1]) {
        const track = (w: number, d: number) => pt(lane * (2.05 + 0.85 * flare(w)) + d, w);
        for (const wheel of [-1, 1]) {
          const a = wheel * 0.99 - 0.29,
            b = wheel * 0.99 + 0.29;
          mark([track(t, a), track(t, b), track(v, b), track(v, a)], crushed ? 0x594f44 : 0x555659);
        }
      }
    }
    // Catch runoff at the yard lip. Keep the grate flush with the grade.
    const lip = h.radius + 1;
    for (const delta of [-0.21, 0, 0.21]) {
      const w = lip + delta;
      mark([pt(-4, w), pt(4, w), pt(4, w + 0.12), pt(-4, w + 0.12)], 0x323434, 0.012);
    }
    return;
  }
  const end = h.kind === 'village' ? span - 3 : span - 8;
  for (let t = start; t < end; t += 2) {
    const v = Math.min(end, t + 2);
    for (const side of [-1, 1]) {
      const centre = (w: number) => side * (1 + 0.13 * Math.cos(w * 0.063));
      const edge = (w: number, d: number) => {
        const wear = h.kind === 'village' ? 0.38 * Math.max(0, 1 - Math.min(w - start, end - w) / 12) : 0;
        return pt(centre(w) + d * (0.39 + 0.06 * Math.sin(w * 0.217) + wear), w);
      };
      mark([edge(t, -1), edge(t, 1), edge(v, 1), edge(v, -1)], r() < 0.17 ? 0x544b3f : 0x624e3a);
    }
  }
}
/** What stands at either side of the way in to a place, which is another thing on each kind of planet. */
export function gateposts(g: G, op: Region, h: Landmark) {
  const r = random(h.seed ^ 0x25911),
    { box, bar } = siteKit(g, h.x, h.y, h.z, h.angle, h.seed);
  for (const side of [-1, 1]) {
    const x = side * 9,
      z = h.radius - 6;
    switch (op.province.terrain) {
      case 'spore':
      case 'ocean':
        for (let j = 0; j < 3; j++) bar([x + j * 0.45, 0, z], [x + j * 0.45, 2.8 + j * 0.32, z], 0.075, 0x695744);
        box(x + 0.44, 2.5, z, 1.7, 0.64, 0.1, op.province.terrain === 'spore' ? 0xcb913e : 0x3d9395);
        break;
      case 'frost':
        box(x, 0.48, z, 4, 0.96, 0.74, 0x546879);
        box(x, 1.06, z, 4.25, 0.28, 0.94, 0xcee6ef);
        bar([x, 0, z], [x, 4, z], 0.064, 0xd16b38);
        break;
      case 'desert':
        box(x, 1.45, z, 0.22, 3.6, 0.25, 0x6f4931);
        box(x, 2.62, z, 3.48, 1.16, 0.15, 0xae5e36, 0.12, 0, 0.09);
        break;
      case 'cinder':
        box(x, 0.58, z, 4.5, 1.26, 1.33, 0x433937);
        box(x, 0.83, z, 4.58, 0.28, 1.41, 0xff963d);
        break;
      case 'crystal':
        for (let j = 0; j < 5; j++) bar([x + j * 0.6, 0, z], [x + j * 0.53, 0.8 + r() * 4, z + 1.45], 0.14, 0xb6344c);
        break;
      case 'storm':
        bar([x, 0, z], [x, 7.4, z], 0.09, 0x8f9aaa);
        for (let j = 0; j < 4; j++) box(x, 3.1 + j * 0.42, z, 0.5, 0.16, 0.5, 0xe2b13c, 0.785);
        bar([x + 1.5, 0, z], [x, 4.6, z], 0.05, 0xb0744a);
        break;
    }
  }
}
/** How high the rock over a tunnel reaches at one of its stations, and how far out from its middle it comes down. */
export const crown = (passage: readonly Station[], j: number) =>
  passage[j]!.roof ?? 10 + Math.min(j, passage.length - 1 - j) * 0.69;
export const burrow = { wall: 8, brow: 5, foot: 25, root: -2 } as const;
/** A station's transverse section is shared by its incoming and outgoing panels.
 * Both the drawn shell and its solids use this tangent through the bend. */
export function tunnelPoint(passage: readonly Station[], j: number, v: number, h: number): Point {
  const a = passage[j - 1] ?? passage[j]!,
    b = passage[j + 1] ?? passage[j]!,
    p = passage[j]!,
    d = distance(a, b);
  return [p.x + (v * (b.z - a.z)) / d, p.y + h, p.z - (v * (b.x - a.x)) / d];
}
export function snowShed(g: G, passage: Station[]) {
  // Rockfall tunnel. The inner arch and broken stone cap are one structure
  // draped over the real carriageway. Both mouths remain open.
  for (let i = 1; i < passage.length; i++) {
    for (const side of [-1, 1]) {
      const p = (u: number, h: number) => tunnelPoint(passage, i, side * u, h),
        q = (u: number, h: number) => tunnelPoint(passage, i - 1, side * u, h);
      const top = crown(passage, i),
        prev = crown(passage, i - 1);
      // A painted band belongs to the lining. Split the face at both edges
      // so it never competes with a second wall for the same depth sample.
      g.quad(q(8, -2), p(8, -2), p(8, 0.88), q(8, 0.88), 0x303537);
      g.quad(q(8, 1.28), p(8, 1.28), p(8, 7), q(8, 7), i % 6 < 3 ? 0x424d54 : 0x414952);
      for (const h of [4.1, 4.46]) g.rod(q(7.9, h), p(7.9, h), 0.115, 0x25272a, 4);
      if (i % 3 === 1) {
        g.rod(p(7.78, 4.04), p(7.78, 4.61), 0.21, 0x9b704e, 4);
        g.rod(p(7.56, 2.44), p(7.56, 2.88), 0.24, i % 2 === 0 ? 0x9e3930 : 0x9db1ae, 4);
      }
      if (i === 1 || i === passage.length - 1) {
        const end = i === 1 ? q : p;
        g.quad(end(8, -2), end(8, 7), end(5, 10), end(25, -2), 0x383f44);
        g.tri(end(8, 7), end(5, 9.3), end(5, 10), 0x5c5c58);
        g.quad(end(5, 9.3), end(0, 9.3), end(0, 11), end(5, 10), 0x646461);
      }
      g.quad(q(8, 7), p(8, 7), p(5, 9.3), q(5, 9.3), 0x30343c);
      g.quad(q(5, 9.3), p(5, 9.3), p(0, 9.3), q(0, 9.3), 0x26272b);
      g.quad(q(8, 0.88), p(8, 0.88), p(8, 1.28), q(8, 1.28), 0x899292);
      g.quad(q(25, -2), p(25, -2), p(5, top), q(5, prev), 0x545455);
      g.quad(q(5, prev), p(5, top), p(0, top + 1), q(0, prev + 1), 0x75797b);
      if (i % 3 === 1 || i === passage.length - 1) {
        g.rod(p(7.72, -1), p(7.72, 7), 0.42, 0x666767);
        g.rod(p(7.72, 7), p(5, 9), 0.42, 0x666767);
        g.rod(p(5, 9), p(0, 9), 0.42, 0x666767);
        g.rod(p(5.2, 8.69), p(3.4, 8.69), 0.166, 0xffe394);
        g.rod(p(7.73, 1.6), p(7.73, 2.3), 0.46, 0xf29d44);
      }
    }
  }
}
