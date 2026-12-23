// The two lines that cross the city: freight in a cutting below the streets, and the elevated line over the east side.
// The cutting is the quiet way from wall to wall. The span that fell from the line points at what fell on it.
import { middle, spanX, spanZ, type City } from './cityPlan.ts';
import { container } from './cityYards.ts';
import { char, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, type Level } from './facades.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow, glazed } from './siteKit.ts';

const concrete = 0x777a73;

/** The parapets along the cutting, as `[x, z, length along z or x, along]`. The ways down stay open. */
export function parapets({ cut, inner }: City): { x: number; z: number; w: number; d: number }[] {
  const out: { x: number; z: number; w: number; d: number }[] = [];
  const stops = [-inner.z, ...cut.bridges.flatMap((b) => [b.z0, b.z1]), inner.z];
  for (let i = 0; i < stops.length; i += 2) {
    const [z0, z1] = [stops[i]!, stops[i + 1]!];
    for (const s of [0, 1]) out.push({ x: s ? cut.x1 - 0.25 : cut.x0 + 0.25, z: (z0 + z1) / 2, w: 0.5, d: z1 - z0 });
  }
  for (const b of cut.bridges)
    for (const z of [b.z0, b.z1]) {
      const mouth = cut.ramps.find((r) => (z === r.z0 && r.from === 0) || (z === r.z1 && r.to === 0));
      const x0 = mouth?.x0 === cut.x0 ? mouth.x1 : cut.x0,
        x1 = mouth?.x1 === cut.x1 ? mouth.x0 : cut.x1;
      out.push({ x: (x0 + x1) / 2, z: z + (z === b.z0 ? 0.25 : -0.25), w: x1 - x0, d: 0.5 });
    }
  return out;
}

export function cutting(c: Colony, city: City, level: Level): void {
  const { box, bar, quad, stripe } = c;
  const { cut, inner, seed } = city;
  const { x0, x1, depth } = cut;
  const xm = (x0 + x1) / 2,
    len = 2 * inner.z,
    wet = c.terrain === 'ocean' || c.terrain === 'spore';
  const wall = tone(concrete, c.terrain === 'desert' ? 0x9a7f58 : 0x4c5150, 0.35);
  quad(
    [x0, -depth, -inner.z],
    [x1, -depth, -inner.z],
    [x1, -depth, inner.z],
    [x0, -depth, inner.z],
    c.terrain === 'frost' ? 0x8f9ca0 : 0x47443f,
  );
  for (const s of [0, 1]) {
    const x = s ? x1 : x0,
      k = s ? -1 : 1;
    box(x - k * 0.6, -depth / 2 - 0.2, 0, 1.24, depth + 0.4, len, wall);
    box(x - k * 0.2, -0.18, 0, 1.5, 0.52, len, tone(wall, 0xffffff, 0.12));
    if (level === 2) continue;
    for (let z = -inner.z + 4; z < inner.z; z += 6.5) {
      box(x + k * 0.2, -depth / 2, z, 0.5, depth, 0.7, tone(wall, 0x25292b, 0.25));
      if (level) continue;
      if (hash(seed, 41, z | 0, s) < 0.4)
        box(
          x + k * 0.05,
          -depth * 0.55,
          z + 3,
          0.05,
          2 + 3 * hash(seed, 42, z | 0, s),
          1.1,
          wet ? 0x3f4a38 : tone(wall, 0x1f2324, 0.36),
        );
      if (hash(seed, 43, z | 0, s) < 0.16) {
        box(x + k * 0.1, -depth + 1.3, z + 3.2, 0.16, 2.6, 2.2, coal);
        box(x + k * 0.3, -depth + 2.75, z + 3.2, 0.3, 0.14, 1.4, lamp);
      }
    }
    // Service pipes on brackets, the length of the wall.
    for (const y of [2.4, 3.1])
      bar([x + k * 0.55, -y, -inner.z], [x + k * 0.55, -y, inner.z], 0.17, y > 3 ? rust : c.paint, level ? 4 : 6);
  }
  for (const p of parapets(city)) {
    box(p.x, 0.56, p.z, p.w, 1.1, p.d, wall);
    if (level < 2) box(p.x, 1.16, p.z, p.w + 0.16, 0.14, p.d + 0.16, trim);
  }
  // Portals: the line runs on under the wall at both ends, behind gates that shut a long time ago.
  for (const s of [-1, 1]) {
    box(xm, -depth / 2, s * (inner.z + 0.4), x1 - x0, depth, 1.2, wall);
    box(xm, -depth + 2.7, s * (inner.z - 0.24), 10.6, 5.4, 0.2, char);
    for (let i = -4; i <= 4; i++)
      if (level < 2) box(xm + i * 1.2, -depth + 2.6, s * (inner.z - 0.42), 0.16, 5.2, 0.16, rust);
    box(xm, -depth + 5.7, s * (inner.z - 0.5), 12, 0.7, 0.7, c.accent);
    box(xm, 0.56, s * (inner.z - 0.25), x1 - x0, 1.1, 0.5, wall);
    if (level < 2) stripe(xm, -depth + 5.4, s * (inner.z - 0.88), 11);
  }
  // Two tracks on ballast. The sleepers stop reading as sleepers past a street or two.
  const tracks = [xm - 2.4, xm + 2.4];
  for (const x of tracks) {
    box(x, -depth + 0.08, 0, 3.5, 0.2, len, 0x5a5650);
    for (const s of [-1, 1]) box(x + s * 0.75, -depth + 0.3, 0, 0.1, 0.17, len, 0x8a8f8c);
    if (level === 0)
      for (let z = -inner.z + 1; z < inner.z; z += 1.3) box(x, -depth + 0.2, z, 2.5, 0.12, 0.28, 0x3b352f);
  }
  for (const b of cut.bridges) {
    const { z } = middle(b),
      d = spanZ(b);
    box(xm, -0.62, z, x1 - x0, 1.1, d - 0.4, tone(wall, 0x202426, 0.4));
    for (const s of [-1, 1]) {
      box(xm, -0.5, z + s * (d / 2 - 0.1), x1 - x0, 1.2, 0.36, c.paint);
      if (level < 2) box(xm, -0.94, z + s * (d / 2 + 0.1), x1 - x0, 0.2, 0.1, c.accent);
    }
    for (const x of [x0 + 7.3, x1 - 7.3])
      for (let i = 0; i < 3; i++) box(x, -depth / 2 - 0.5, z + (i - 1) * d * 0.36, 0.9, depth - 0.8, 1.1, concrete);
    if (level < 2)
      for (const s of [-1, 1])
        box(xm + s * 2.4, -1.26, z, 0.7, 0.14, d * 0.6, hash(seed, 44, z | 0) < 0.5 ? lamp : rust);
  }
  for (const r of cut.ramps) {
    quad(
      [r.x0, r.from + 0.04, r.z0],
      [r.x1, r.from + 0.04, r.z0],
      [r.x1, r.to + 0.04, r.z1],
      [r.x0, r.to + 0.04, r.z1],
      0x56585a,
    );
    const x = r.x0 === x0 ? r.x1 : r.x0;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const z = r.z0 + ((i + 0.5) * spanZ(r)) / n,
        y = r.from + ((r.to - r.from) * (i + 0.5)) / n;
      box(x, (y - depth) / 2 - 0.3, z, 0.6, depth + y + 0.6, spanZ(r) / n, wall);
      if (level < 2) {
        box(x, y + 0.62, z, 0.12, 0.12, spanZ(r) / n, yellow);
        box(x, y + 0.2, z, 0.16, 1, 0.16, frame);
      }
      if (level === 0)
        box((r.x0 + r.x1) / 2, y + 0.07, z, spanX(r) - 0.6, 0.03, 0.18, trim, 0, Math.atan2(r.from - r.to, spanZ(r)));
    }
  }
  // A freight train that stopped halfway: an engine, flats, tanks, and three cars over on their sides.
  const start = city.plaza.z1 + 62;
  for (let i = 0; i < 9; i++) {
    const z = start - i * 14.2,
      over = i > 4 && i < 8,
      x = tracks[0]! + (over ? 1.4 : 0),
      y = -depth;
    if (z < -inner.z + 10 || z > inner.z - 10) continue;
    if (over) {
      box(
        x + (i % 2) * 2,
        y + 1.5,
        z,
        2.9,
        2.7,
        12.4,
        tone([c.paint, rust, c.accent][i % 3] === rust ? 0x7a4030 : c.paint, 0x3a3330, 0.4),
        0.16 * (i % 2 ? 1 : -1),
        0,
        1.35,
      );
      if (level < 2)
        for (const e of [-1, 1])
          for (const s of [-1, 1])
            bar([x + 2.6, y + 2 + s * 0.8, z + e * 4], [x + 2.9, y + 2 + s * 0.8, z + e * 4], 0.45, coal, 7);
      continue;
    }
    box(x, y + 0.95, z, 2.7, 0.44, 13, coal);
    if (level < 2)
      for (const e of [-1, 1]) for (const q of [-1, 1]) box(x, y + 0.66, z + e * 4.6 + q * 0.9, 2.3, 0.62, 0.7, frame);
    if (i === 0) {
      box(x, y + 2.5, z - 1.4, 2.6, 2.7, 9.6, c.paint);
      box(x, y + 2.3, z + 5, 2.4, 2.3, 2.6, c.accent);
      box(x, y + 3, z + 5.4, 2.44, 0.8, 1.7, glazed(0x24353a));
      if (level < 2) for (const s of [-1, 1]) box(x + s * 0.8, y + 1.7, z + 6.36, 0.34, 0.24, 0.1, lamp);
    } else if (i % 3 === 0) {
      bar([x, y + 2.5, z - 5.8], [x, y + 2.5, z + 5.8], 1.36, 0x8b8f88, level === 2 ? 6 : 10);
      if (level < 2) box(x, y + 3.9, z, 1, 0.4, 1.4, frame);
    } else container(c, x, y + 1.16, z, false, seed + i, level);
  }
  // A halt under the middle bridge.
  const halt = middle(cut.bridges[1]!).z;
  box(x1 - 4.1, -depth + 0.5, halt, 3.2, 1, 40, concrete);
  box(x1 - 5.6, -depth + 1.03, halt, 0.3, 0.06, 40, yellow);
  if (level < 2)
    for (let i = -2; i <= 2; i++) {
      box(x1 - 3.4, -depth + 1.4, halt + i * 7.4, 0.6, 0.12, 2, 0x7c5b3d);
      box(x1 - 2.7, -depth + 2.7, halt + i * 7.4, 0.1, 0.9, 2.4, i % 2 ? c.accent : bone);
    }
}

/** The elevated line, its station and the train that never left. */
export function viaduct(c: Colony, city: City, level: Level): void {
  const { box, bar, cable } = c;
  const { line, seed, scar } = city;
  const { x, deck, piers, stop, gap } = line;
  const body = tone(c.wallTint, 0x565b59, 0.45);
  for (const [i, z] of piers.entries()) {
    box(x, deck / 2 - 0.7, z, 1.9, deck - 1.4, 2.3, body);
    box(x, 0.5, z, 3, 1, 3.4, tone(body, 0x2a2e30, 0.3));
    box(x, deck - 1.5, z, 7.6, 1, 2.2, body);
    if (level < 2) {
      box(x, deck - 2.4, z, 4.6, 0.9, 1.9, body);
      for (const s of [-1, 1]) {
        box(x + s * 0.97, 1.7, z, 0.06, 0.8, 2, yellow);
        box(x + s * 1.53, 0.7, z, 0.06, 0.4, 3, c.accent);
      }
      box(x, 4.2, z + 1.17, 0.9, 1.1, 0.06, i % 3 ? bone : signal);
    }
  }
  const span = (z0: number, z1: number, i: number) => {
    const z = (z0 + z1) / 2,
      l = z1 - z0;
    box(x, deck - 0.6, z, 5.4, 1, l, body);
    box(x, deck, z, 8.6, 0.42, l, tone(body, 0x33383a, 0.2));
    for (const s of [-1, 1]) {
      box(x + s * 4.2, deck + 0.66, z, 0.26, 1.1, l, i % 4 ? body : c.paint);
      if (level === 2) continue;
      box(x + s * 4.36, deck + 0.94, z, 0.08, 0.2, l, c.accent);
      for (const e of [-1, 1]) box(x + s * 2 + e * 0.72, deck + 0.32, z, 0.12, 0.2, l, trim);
      if (level === 0)
        for (let t = z0 + 0.7; t < z1; t += 1.6) box(x + s * 2, deck + 0.24, t, 2.2, 0.08, 0.3, 0x3a3f40);
      if (level === 0) for (let t = z0 + 1.6; t < z1; t += 3.2) box(x + s * 4.36, deck + 0.5, t, 0.1, 0.9, 0.3, frame);
    }
  };
  let from = line.z0;
  for (let i = 0; i < piers.length; i++) {
    const to = piers[i]!;
    if (i - 1 !== gap) span(from, to, i);
    from = to;
  }
  if (piers.length - 1 !== gap) span(from, line.z1, piers.length);
  // The fallen span lies in the street with its rails still bolted down.
  const a = piers[gap]!,
    b = piers[gap + 1] ?? line.z1,
    mid = (a + b) / 2,
    l = b - a;
  const side = scar.x > x ? 1 : -1;
  box(
    x + side * 1.6,
    deck * 0.44,
    a + l * 0.3,
    8.4,
    1.3,
    l * 0.66,
    body,
    0.05,
    Math.asin(Math.min(0.9, (deck - 1.4) / (l * 0.66))),
    0.06,
  );
  box(x + side * 2.2, 0.8, b - l * 0.22, 8.2, 1.2, l * 0.4, body, 0.18, -0.12, 0.1 * side);
  if (level < 2) {
    c.rubble(x + side, mid, 6, l * 0.4, level ? 18 : 46, 2.4);
    for (let i = 0; i < 7; i++) {
      const u = x - 3.4 + i * 1.1;
      bar([u, deck - 0.4, a + 0.1], [u + (i % 2 ? 0.4 : -0.3), deck - 1.8 - (i % 3), a + 1.6], 0.06, rust, 3);
      bar([u, deck - 0.4, b - 0.1], [u + (i % 2 ? 0.4 : -0.3), deck - 1.7 - (i % 2), b - 1.4], 0.06, rust, 3);
    }
  }
  // The station over the plaza's edge: platforms, a folded roof and stairs at each end.
  const [z0, z1] = stop,
    zm = (z0 + z1) / 2,
    long = z1 - z0;
  for (const s of [-1, 1]) {
    box(x + s * 5.5, deck + 0.5, zm, 2.6, 0.9, long, concrete);
    box(x + s * 4.36, deck + 0.98, zm, 0.24, 0.05, long, yellow);
    box(x + s * 6.7, deck + 1.9, zm, 0.14, 2, long, 0x3d5f63);
    c.quad(
      [x + s * 7.6, deck + 4.4, z0 - 2],
      [x + s * 7.6, deck + 4.4, z1 + 2],
      [x + s * 1.1, deck + 6.4, z1 + 2],
      [x + s * 1.1, deck + 6.4, z0 - 2],
      c.paint,
    );
    box(x + s * 7.6, deck + 4.4, zm, 0.3, 0.5, long + 4, c.accent);
    box(x + s * 6.4, deck / 2 - 0.2, zm - long * 0.36, 0.7, deck, 0.7, body);
    box(x + s * 6.4, deck / 2 - 0.2, zm + long * 0.36, 0.7, deck, 0.7, body);
    if (level === 2) continue;
    for (let i = 0; i <= 6; i++) {
      const z = z0 + (long * i) / 6;
      bar([x + s * 6.6, deck + 0.9, z], [x + s * 6.6, deck + 4.7, z], 0.14, frame, 4);
      bar([x + s * 6.6, deck + 3.4, z], [x + s * 2, deck + 6.1, z], 0.1, frame, 3);
      if (level === 0 && i < 6) box(x + s * 5.9, deck + 1.36, z + long / 12, 0.6, 0.14, 2.4, 0x7c5b3d);
      if (level === 0 && i < 6) box(x + s * 4, deck + 5, z + long / 12, 0.3, 0.12, 3.4, i % 3 === 1 ? rust : lamp);
    }
    // Stairs fold back along the pavement.
    const e = s,
      foot = zm + e * (long / 2 + 12),
      head = zm + e * (long / 2);
    const steps = level ? 6 : 20;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      box(
        x + s * 6,
        (deck + 0.9) * t,
        foot + (head - foot) * t,
        2.1,
        level ? 1 : 0.42,
        12 / steps + 0.1,
        tone(body, 0x3b4042, 0.3),
      );
    }
    for (const k of [-1.1, 1.1]) bar([x + s * 6 + k, 1, foot], [x + s * 6 + k, deck + 1.9, head], 0.07, trim, 4);
  }
  if (level < 2) {
    for (const e of [-1, 1]) {
      const z = zm + e * (long / 2 + 1.7);
      box(x, deck + 3.4, z, 5, 1.4, 0.3, coal);
      for (let i = 0; i < 6; i++) box(x - 1.9 + i * 0.72, deck + 3.4, z + e * 0.17, 0.44, 0.7, 0.05, bone);
    }
  }
  carriageOn(c, x + 2, deck + 0.4, zm - 14, 3, level, hash(seed, 50) < 0.5);
  // The last car of the other set hangs where the track gave way.
  box(x - 2, deck + 1.1, a - 6.2, 2.7, 2.7, 13.4, c.wallTint, 0, 0.17);
  if (level < 2) {
    box(x - 2, deck + 1.5, a - 6.2, 2.74, 0.9, 12.2, 0x2b3c40, 0, 0.17);
    box(x - 2, deck + 0.5, a - 6.2, 2.76, 0.26, 13.4, c.accent, 0, 0.17);
    cable([x - 3, deck + 0.5, a], [x - 1, deck + 0.4, b], 3.8, 0.05);
  }
  for (const z of [line.z0, line.z1]) {
    box(x, deck + 1.1, z, 8.2, 1.9, 0.6, c.accent);
    if (level < 2) for (const s of [-1, 1]) box(x + s * 2, deck + 1, z - Math.sign(z) * 0.6, 1.5, 1.2, 0.9, orange);
  }
}

function carriageOn(c: Colony, x: number, y: number, z: number, n: number, level: Level, lit: boolean) {
  const { box } = c;
  for (let i = 0; i < n; i++) {
    const v = z + i * 14.4;
    box(x, y + 1.75, v, 2.72, 2.7, 13.7, c.wallTint);
    box(x, y + 3.2, v, 2.3, 0.3, 13.2, steel);
    box(x, y + 2.2, v, 2.78, 1, 12.6, lit ? 0xcbb072 : 0x2b3c40);
    box(x, y + 0.9, v, 2.78, 0.3, 13.7, c.accent);
    if (level) continue;
    for (const s of [-1, 1]) {
      for (let k = -4; k <= 4; k++) box(x + s * 1.38, y + 2.2, v + k * 1.42, 0.06, 1.04, 0.24, c.wallTint);
      for (const k of [-3.4, 3.4]) box(x + s * 1.4, y + 1.8, v + k, 0.06, 2.1, 1.5, tone(c.paint, 0x222729, 0.3));
      box(x + s * 0.8, y + 0.36, v + s * 4.4, 0.4, 0.5, 2.6, coal);
    }
    if (i) box(x, y + 1.7, v - 7.2, 2, 2.2, 0.9, coal);
  }
}
