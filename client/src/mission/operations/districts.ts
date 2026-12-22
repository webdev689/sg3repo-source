import { distance, random, gridOf } from './land.ts';
import type { Operation, Station } from './layout.ts';
import type { Region, Landmark } from './regions.ts';
import type { G, Point } from '../render/g.ts';
import { mix } from '../field/kit.ts';
import { groundMark } from './groundMark.ts';
import { siteKit } from './siteKit.ts';

export function isRegion(op: Operation): op is Region {
  return 'landmarks' in op;
}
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
] as const;
export const tint = [
  0, 0x6f8553, 0x355743, 0x565052, 0xb09859, 0x6c2c43, 0x655b4b, 0x83a68e, 0xc4d4dc, 0x472e2d, 0xd3a466, 0x50675d,
  0x634240, 0x873e55,
];
export function zones(op: Operation) {
  const { extent, count } = gridOf(op);
  const result = new Uint8Array(count * count);
  if (!isRegion(op)) return result;
  const growth = op.landmarks.find((h) => h.kind === 'overrun')!,
    farm = op.landmarks.find((h) => h.kind === 'village')!;
  const p = op.province.id,
    climate = op.province.climate;
  const sick = op.sites.find((h) => h.kind === 'siphon')!;
  const f = Math.sin(farm.angle),
    c = Math.cos(farm.angle);
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const x = 4 * i - extent,
        z = 4 * j - extent,
        k = i + count * j,
        y = op.heights[k]!,
        t = op.land.n(x, z, 131, 982);
      const moisture = op.land.n(x, z, 222, 641) * 0.6 + 0.4 * t;
      const slope =
        Math.abs(op.heights[k + (i < count - 1 ? 1 : -1)]! - y) +
        Math.abs(op.heights[k + (j < count - 1 ? count : -count)]! - y);
      const u = (x - farm.x) * c + (z - farm.z) * f,
        v = (z - farm.z) * c - (x - farm.x) * f;
      const infected =
        (x - growth.x) ** 2 + (z - growth.z) ** 2 < (105 + t * 135) ** 2 ||
        (x - sick.x) ** 2 + (z - sick.z) ** 2 < (58 + t * 84) ** 2;
      let code = 0;
      if (infected || (p === 'suture' && moisture > 0.64)) code = 5;
      else if ((p === 'briar' || p === 'mire') && Math.abs(u) < 155 && Math.abs(v) < 126 && slope < 3.32 && y > 2)
        code = 4;
      else if (p === 'tern' && y + 18 * t > 52) code = 8;
      else if (slope > 3.6) code = p === 'rusk' ? 12 : 3;
      else if (y < 6) code = climate === 'rain' ? 7 : p === 'rusk' ? 9 : 3;
      else if (climate === 'rain') {
        if (y < 19 && moisture > 0.35) code = 1;
        else if (moisture > 0.455 && y < 93) code = 2;
        else if (y > 72 && moisture > 0.4) code = 11;
      } else if (p === 'bastion') code = moisture > 0.51 ? 10 : 0;
      else if (p === 'rusk') code = t > 0.61 ? 9 : 12;
      else if (p === 'tern') code = t > 0.5 ? 11 : 3;
      else if (p === 'suture') code = t > 0.57 ? 13 : 0;
      if (op.reserved[k]) code = 6;
      result[k] = code;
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
      op.landmarks.some((s) => distance(s, { x, z }) < s.radius + 4)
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
  g.box(a.x, (plant.y + a.y) * 0.5, a.z, 0.57, a.y - plant.y, 0.57, 0x343637, yaw);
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
  if (h.kind === 'platform') return;
  const span = distance(h, h.access),
    c = Math.cos(h.angle),
    s = Math.sin(h.angle);
  const pt = (u: number, w: number, lift = 0.1): Point => {
    const x = h.x + c * u - s * w,
      z = h.z + s * u + c * w;
    return [x, op.height(x, z) + lift, z];
  };
  const r = random(h.seed ^ 0x25910);
  // The city's apron carries on into the approach rather than ending
  // midway across the clearing. Two torn shoulders taper into the junction.
  if (h.kind === 'city') {
    for (let t = 60; t < span - 3; t += 2) {
      const v = Math.min(span - 3, t + 2);
      const edge = (w: number, s: number) =>
        pt(s * (4.15 + 0.24 * Math.sin(w * 1.17 + s) + Math.max(0, 1 - (span - w) / 14) * 2.75), w);
      groundMark(
        g,
        op.height,
        [edge(t, -1), edge(t, 1), edge(v, 1), edge(v, -1)],
        t % 14 === 0 ? 0x524d48 : 0x494747,
        0.037,
      );
      for (const s of [-1, 1]) {
        groundMark(g, op.height, [pt(s * 1.42, t), pt(s * 2.05, t), pt(s * 2.05, v), pt(s * 1.42, v)], 0x393638, 0.058);
        if (t % 6 === 0)
          groundMark(
            g,
            op.height,
            [pt(s * 3.38, t), pt(s * 3.52, t), pt(s * 3.52, v), pt(s * 3.38, v)],
            0xada184,
            0.074,
          );
      }
    }
  }
  for (let t = h.radius - 8; h.kind !== 'city' && t < span - 8; t += 2) {
    const v = Math.min(span - 8, t + 2);
    for (const side of [-1, 1]) {
      const centre = (w: number) => side * (1 + 0.13 * Math.cos(w * 0.063));
      const edge = (w: number, d: number) => pt(centre(w) + d * (0.39 + 0.06 * Math.sin(w * 0.217)), w);
      groundMark(g, op.height, [edge(t, -1), edge(t, 1), edge(v, 1), edge(v, -1)], r() < 0.17 ? 0x544b3f : 0x624e3a);
    }
  }
  if (h.kind === 'village' && op.province.climate === 'rain') {
    // The field rows turn with the original housing strip and stop at a road cut.
    for (let i = 0; i < 22; i++) {
      const u = -134 + 3.8 * i;
      for (let w = -69; w < 50; w += 5) {
        const [x, y, z] = pt(u, w);
        if (
          y < 2 ||
          op.roadDistance(x, z) < 10 ||
          Math.abs(pt(u, w + 5)[1] - y) > 2.6 ||
          op.landmarks.some((p) => p !== h && distance(p, { x, z }) < p.radius + 4)
        )
          continue;
        const edges = [pt(u - 0.75, w), pt(u + 0.72, w), pt(u + 0.72, w + 5), pt(u - 0.75, w + 5)];
        if (
          edges.some(
            ([a, b, c]) =>
              b < 2 || op.roadDistance(a, c) < 10 || op.sites.some((site) => distance(site, { x: a, z: c }) < 36),
          )
        )
          continue;
        groundMark(g, op.height, edges, i % 3 === 0 ? 0x665039 : 0x847a42);
        if (i % 3 !== 0 && r() < 0.48) {
          const [a, b, c] = pt(u, w + 2.3, 0);
          const reach = 0.35 + 0.3 * r(),
            leaf = i % 2 ? 0x605d35 : 0x857538;
          for (const side of [-1, 1]) {
            const end = pt(u + 0.43 * side, w + 2.3 + 0.27 * side, reach);
            g.tri([a - 0.22, b - 0.06, c], [a + 0.17, b - 0.06, c + 0.31], end, leaf);
          }
        }
        if (i % 7 === 0 && w % 10 === 1) g.box(x, y + 0.35, z, 0.19, 1.42, 0.19, 0x635345);
      }
    }
  }
  // Emblems, panels, roof equipment and foundations weather differently on each planet.
  const { box, bar } = siteKit(g, h.x, h.y, h.z, h.angle, h.seed);
  for (const side of [-1, 1]) {
    const x = side * 9,
      z = h.radius - 6;
    switch (op.province.id) {
      case 'briar':
      case 'mire':
        for (let j = 0; j < 3; j++) bar([x + j * 0.45, 0, z], [x + j * 0.45, 2.8 + j * 0.32, z], 0.075, 0x695744);
        box(x + 0.44, 2.5, z, 1.7, 0.64, 0.1, op.province.id === 'briar' ? 0xcb913e : 0x3d9395);
        break;
      case 'tern':
        box(x, 0.48, z, 4, 0.96, 0.74, 0x546879);
        box(x, 1.06, z, 4.25, 0.28, 0.94, 0xcee6ef);
        bar([x, 0, z], [x, 4, z], 0.064, 0xd16b38);
        break;
      case 'bastion':
        box(x, 1.45, z, 0.22, 3.6, 0.25, 0x6f4931);
        box(x, 2.62, z, 3.48, 1.16, 0.15, 0xae5e36, 0.12, 0, 0.09);
        break;
      case 'rusk':
        box(x, 0.58, z, 4.5, 1.26, 1.33, 0x433937);
        box(x, 0.83, z, 4.58, 0.28, 1.41, 0xff963d);
        break;
      case 'suture':
        for (let j = 0; j < 5; j++) bar([x + j * 0.6, 0, z], [x + j * 0.53, 0.8 + r() * 4, z + 1.45], 0.14, 0xb6344c);
        break;
    }
  }
}
export function snowShed(g: G, passage: Station[]) {
  // Rockfall tunnel. The inner arch and broken stone cap are one structure
  // draped over the real carriageway. Both mouths remain open.
  for (let i = 1; i < passage.length; i++) {
    const at = (j: number, v: number, h: number): Point => {
      const a = passage[j - 1] ?? passage[j]!,
        b = passage[j + 1] ?? passage[j]!,
        p = passage[j]!,
        d = distance(a, b);
      return [p.x + (v * (b.z - a.z)) / d, p.y + h, p.z - (v * (b.x - a.x)) / d];
    };
    for (const side of [-1, 1]) {
      const p = (u: number, h: number) => at(i, side * u, h),
        q = (u: number, h: number) => at(i - 1, side * u, h);
      const crown = (j: number) => 10 + Math.min(j, passage.length - 1 - j) * 0.69;
      const top = crown(i),
        prev = crown(i - 1);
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
      g.quad(q(8, 0.88), p(8, 0.88), p(8, 1.28), q(8, 1.28), 0xdbc38b);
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
