// The apron and the hull close by: the signal cable and its sockets, the buried steps, grit, the broken floodlights,
// the outwash vanes over the door, the seed cups, the starboard pressure bays, the rail collars at the breach and the
// foil ribbons around it.
import type { G } from '../render/g.ts';
import { DeepReach } from '../wreck/wreck.ts';
import { height } from './ground.ts';
import { stain } from './terrain.ts';
import { abs, atan2, cos, flora, lerpPoint, pick, R, rand, sin, species, stone, type V } from './kit.ts';

/** The apron's dressing, the seed cups, the pressure bays and the breach's collars and foil. */
export function surface(g: G): void {
  const coal = '#141b22',
    rubber = '#262429',
    edge = '#839494',
    steel = '#415662',
    iron = '#313944',
    amber = '#de9860',
    rust = '#805440';
  const { abyss, plate, brass } = DeepReach.colors;
  // The apron’s temporary signal cable lies where the search team dragged
  // it around the perimeter. All straps are flush, never gameplay obstacles.
  const socket = (x: number, z: number, ang: number): void => {
    const p = (u: number, v: number, w: number): V => [
      x + u * cos(ang) + w * sin(ang),
      v,
      z + w * cos(ang) - u * sin(ang),
    ];
    g.box(...p(0, 0.037, 0), 0.33, 0.089, 0.56, rubber, ang);
    g.box(...p(0, 0.092, 0.025), 0.314, 0.04, 0.412, steel, ang);
    g.box(...p(0, 0.125, 0.03), 0.25, 0.04, 0.266, coal, ang);
    for (const s of [-1, 1]) g.box(...p(0.085 * s, 0.147, 0.01), 0.045, 0.015, 0.196, amber, ang);
    g.rod(p(0, 0.052, -0.306), p(0, 0.052, -0.194), 0.104, iron, 6);
    g.rod(p(0, 0.052, 0.25), p(0, 0.052, 0.32), 0.095, steel, 6);
  };
  for (const s of [-1, 1]) {
    const points =
      s > 0
        ? [
            [2.71, -86.93],
            [2.58, -88.7],
            [2.71, -90.3],
            [2.61, -91.1],
            [2.31, -92.4],
            [2.68, -94.2],
            [3.56, -95],
            [3.72, -96.14],
            [3.19, -97.51],
            [2.19, -98.61],
            [1.95, -99.11],
          ]
        : [
            [-2.6, -86.95],
            [-2.9, -88.73],
            [-3.46, -90.34],
            [-4.33, -91.73],
            [-4.61, -92.09],
            [-4.92, -92.12],
            [-5.37, -91.88],
            [-5.86, -91.12],
            [-6.16, -90.31],
          ];
    let last: V | undefined;
    for (let j = 0; j < points.length; j++) {
      const [x, z] = points[j]! as [number, number],
        p: V = [x, 0.047, z];
      if (last) {
        const a = atan2(last[0] - x, last[2] - z);
        g.rod(last, p, 0.053, coal, 5);
        g.rod([last[0] + 0.064, 0.04, last[2]], [x + 0.064, 0.04, z], 0.022, j % 3 === 0 ? rust : rubber, 4);
        const v = lerpPoint(last, p, 0.52),
          w = lerpPoint(last, p, 0.59);
        g.rod(v, w, 0.06, j % 3 === 1 ? amber : steel, 4);
        if (j === 4 || j === 8) socket(x, z, a);
      }
      last = p;
    }
    // Metal steps buried in clods with sparse reflective tape, a faint tread
    // imprint and buried sections under the churned turf.
    for (let i = 0; i < 10; i++) {
      const x = (1.69 + 0.07 * cos(i * 2.93)) * s,
        z = -87.65 - i * 1.13;
      for (let j = 0; j < 4; j++) {
        if (rand() < 0.24) continue;
        const q = x + R(-0.08, 0.08),
          h = 0.023 + rand() * 0.012,
          v = z - 0.15 * j;
        const c = pick(['#37333a', '#302c2b', '#655448', '#8c735c']);
        g.quad([q - 0.17, h, v], [q + 0.14, h, v + 0.031], [q + 0.21, h, v - 0.063], [q - 0.15, h, v - 0.084], c);
      }
      if (i % 3 === 1) {
        const a = R(-0.16, 0.24);
        g.box(x, 0.027, z, 0.51, 0.066, 0.63, iron, a);
        g.box(x, 0.062, z, 0.447, 0.026, 0.57, coal, a);
        for (let j = 0; j < 4; j++)
          g.box(x + 0.044 * sin(a) * j, 0.088, z - 0.19 + 0.118 * j, 0.36, 0.02, 0.073, j === 2 ? amber : steel, a);
        stain(g, x, z, 0.48, 0.41, '#2c2a2d', 0.011);
      }
    }
    for (let i = 0; i < 125; i++) {
      const x = s * R(1.8, 12),
        z = R(-94.1, -87.31);
      const r = R(0.011, 0.083),
        h = R(0.015, 0.096);
      g.tri([x - r, 0.01, z], [x, 0.013, z + 0.134], [x + r, h, z - 0.09], pick([steel, rust, iron, stone[2]!]));
    }
    // Broken floodlights bracketing the dead bay. Never cross the player's
    // exit path. Their baffles lean outward like the split armor above.
    for (let k = 0; k < 3; k++) {
      const x = s * (3.75 + 2.83 * k),
        y = 4.1 + k * 0.41,
        z = -87.33 - k * 0.08;
      g.box(x, y, z, 0.994, 0.657, 0.41, iron, 0, -0.32, 0.06);
      g.box(x, y - 0.08, z - 0.21, 0.831, 0.42, 0.19, coal, 0, -0.32, 0.06);
      for (let j = 0; j < 4; j++) {
        const u = x - 0.31 + 0.198 * j;
        g.box(
          u,
          y - 0.12,
          z - 0.335,
          0.152,
          0.269,
          0.06,
          j === 0 && s === 1 ? steel : k === 0 ? '#f7cd84' : k === 2 ? '#823f32' : '#556766',
          0,
          -0.32,
        );
      }
      if (!k) g.glow(x, y - 0.1, z - 0.53, 2.42, '#f7944b', 0.34);
    }
    // Broken outwash vanes and sockets. On the rearward view the blade
    // silhouette frames the exit route, rather than floating over it.
    for (let i = 0; i < 6; i++) {
      const x = s * (1.35 + i * 1.87),
        y = 12.52 - 0.22 * i,
        z = -86.28;
      const a: V = [x, y, z],
        b: V = [x + s * 1.64, y - 0.3, z - 0.02],
        c: V = [x + s * 1.44, y - 2.2, z - 0.52],
        d: V = [x - s * 0.2, y - 1.9, z - 0.5];
      g.quad(a, b, c, d, i % 3 ? plate : abyss);
      for (let j = 0; j < 3; j++) {
        const q = 0.29 + 0.21 * j;
        g.rod(lerpPoint(a, d, q), lerpPoint(b, c, q), 0.094, j === 1 && i % 3 === 0 ? brass : coal, 4);
      }
      g.rod(a, b, 0.122, steel, 4);
      g.rod(a, d, 0.16, iron, 4);
    }
  }
  // Windshorn seed cups. Petals and seed pods have thickness in silhouette
  // while the lower growth stays on crossed, alpha-tested billboard cards.
  for (const [x, z, r, infected] of [
    [-23.44, -115, 0.71, 0],
    [-24, -114, 0.86, 0],
    [-25, -115, 0.64, 1],
    [-18.72, -113.36, 0.95, 1],
    [17.94, -121, 0.81, 0],
    [15.73, -118.21, 0.83, 1],
    [-15.91, -97, 0.77, 1],
    [12.62, -89, 0.74, 1],
    [5.56, -91.12, 0.8, 0],
    [4.39, -93, 0.39, 1],
    [-4.72, -92.63, 0.68, 1],
    [-6.26, -94, 0.63, 1],
    [-8.21, -101.4, 0.39, 0],
    [7.63, -99.47, 0.53, 1],
    [11.47, -94, 0.77, 0],
    [31.3, -46.11, 1, 1],
    [35.34, -39.34, 1.12, 0],
    [46.76, -36, 1.33, 0],
  ] as const) {
    const y = height(x, z);
    stain(g, x, z, r * 0.82, r * 0.66, '#30262d', 0.012);
    const colors = infected
      ? ['#350f22', '#741937', '#c64336', '#e79158']
      : ['#182d31', '#234854', '#488076', '#cb995a'];
    for (let j = 0; j < 3; j++) {
      const a = j * 2.4 + x * 0.61;
      const v = infected ? (j === 2 ? 10 : 11) : j === 2 ? 2 : 3,
        c = flora[v],
        h = r * species[v]!.meters * (j === 2 ? 0.57 : 1.06);
      if (c) g.sprite(c, x + r * cos(a) * 0.45, y - r * 0.04, z + r * sin(a) * 0.45, (h * c.width) / c.height, h);
    }
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        h = r * R(0.36, 1.1),
        u = sin(a),
        v = cos(a);
      const at = (d: number, m: number, w = 0): V => [x + r * (u * d + w * v), y + m * h, z + r * (v * d - u * w)];
      const base = at(0.06, 0),
        knuckle = at(0.37, 0.92),
        tip = at(0.73, 0.63);
      for (const s of [-1, 1]) {
        const b = at(0.24, 0.61, 0.093 * s),
          c = at(0.54, 0.75, 0.057 * s);
        g.tri(base, b, knuckle, s > 0 ? colors[1]! : colors[0]!);
        g.tri(b, knuckle, c, colors[1]!);
        g.tri(knuckle, tip, c, s > 0 ? colors[2]! : colors[1]!);
      }
      const spine = at(0.275, 0.69);
      g.tri(base, at(0.26, 0.69, -0.016), knuckle, colors[2]!);
      for (let v = 0; v < 5; v++) {
        const l = 0.24 + 0.128 * v;
        const stem = lerpPoint(base, spine, l),
          hull = lerpPoint(base, spine, l + 0.11);
        const end = at(0.48 + sin(v + j) * 0.22, l - 0.13 + 0.15 * sin(v * 7 + j), 0.17 * (v % 2 ? 1 : -1));
        g.tri(stem, hull, end, colors[v % 3]!);
      }
      if (j % 3 === 1) {
        g.rod(knuckle, at(0.32, 1.25), 0.018 * r, colors[1]!, 3);
        g.rod(at(0.32, 1.25), at(0.39, 1.43), 0.047 * r, colors[2]!, 5);
        g.rod(at(0.39, 1.43), at(0.41, 1.49), 0.044 * r, colors[3]!, 5);
      }
    }
  }
  // Pressure bays along the starboard side. Removable equipment housings
  // leave a gap at the entry. Four panels wear the impact down to bare ribs.
  const skin = (z: number, y: number, v = 0): V => [14.43 + 0.044 * (z + 86) + v, y, z];
  for (let i = 0; i < 12; i++) {
    const z = -86 + i * 9;
    if (i === 4 || i === 3 || i === 7) continue;
    const h = 7.71 + 0.121 * (z + 86);
    for (let j = 0; j < 3; j++) {
      const u = z + 2.4 + 2.34 * j,
        y = h - 3.95;
      const p = (x: number, v: number, a: number): V => skin(u + x, y + v, a);
      g.quad(p(-0.99, -2.65, 0.25), p(-0.99, 1.59, 0.25), p(0.99, 1.59, 0.25), p(0.99, -2.65, 0.25), iron);
      for (const s of [-1, 1]) {
        g.rod(p(s * 0.99, -2.8, 0.34), p(s * 0.99, 1.6, 0.34), 0.107, steel, 4);
        g.rod(p(s * 0.99, 1.49, 0.34), p(s * 0.64, 1.84, 0.18), 0.11, coal, 4);
        g.rod(p(s * 0.43, -1.9, 0.29), p(s * 0.43, 0.87, 0.29), 0.143, coal, 4);
      }
      for (let k = 0; k < 4; k++)
        g.rod(
          p(-0.96, k * 0.52 - 1.65, 0.43),
          p(0.96, k * 0.52 - 1.65, 0.43),
          0.066,
          k === 3 && j === 0 ? brass : steel,
          4,
        );
      g.box(...p(0.06, 1, 0.44), 0.18, 0.42, 1.53, coal, 0, 0.04, 0);
      g.box(...p(0.06, 1, 0.57), 0.08, 0.12, 1.33, j === 1 && i % 4 === 0 ? amber : steel);
    }
  }
  // Rail collars splintered around the breach. Their bottoms sit under
  // the soil lip. The multiple layers frame a dark cavity lit from within.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = 7.2 + 1.62 * i,
        z = -45.51 + 3.52 * s,
        d = R(-0.34, 0.34);
      const p = (a: number, h: number, k = 0): V => [x + a, h + d, z - s * k];
      const a = p(0, 3.18),
        b = p(0.07, 5.47, 0.61),
        c = p(-0.06, 10, 0.69),
        d1 = p(0.05, 12.4, 1.41);
      g.rod(a, b, 0.29, steel, 5);
      g.rod(b, c, 0.23, i % 3 ? iron : rust, 5);
      g.rod(c, d1, 0.31, iron, 5);
      g.rod(d1, p(0, 13, 2.8), 0.32, steel, 5);
      for (let j = 0; j < 3; j++) {
        const m = lerpPoint(b, c, 0.1 + j * 0.31);
        g.box(...m, 0.67, 0.39, 0.59, iron);
        g.box(m[0], m[1], m[2] - 0.34 * s, 0.48, 0.14, 0.12, steel);
      }
      g.rod(p(0.2, 5, 0.58), p(1.43, 6.78, 0.47), 0.14, coal, 4);
      g.rod(p(0, 11.8, 1.06), p(0, 11.4, 1.21), 0.15, i % 2 === 1 ? '#e98e4a' : amber, 5);
    }
    for (let i = 0; i < 10; i++) {
      const a: V = [R(15.1, 16.45), R(2.8, 13.1), -45.5 + 4.52 * s],
        b: V = [a[0] + R(0.14, 0.65), a[1] - R(0.06, 0.56), a[2]],
        c: V = [a[0] + R(0.73, 1.32), a[1] + R(-1, 1), a[2] - s * R(0.31, 1.2)];
      g.tri(a, b, c, steel);
      g.rod(b, c, 0.052, i % 3 === 1 ? rust : edge, 3);
    }
  }
  // Tattered foil ribbons around the door. Reflections guide the last
  // 1.5 seconds across exposed tendrils before the cut to lower decks.
  for (let j = 0; j < 17; j++) {
    const x = R(10, 15.4),
      z = R(-49.2, -42.5);
    const y = abs(z + 47) < 1.04 ? R(10.73, 12.47) : R(6.6, 11.75);
    const a: V = [x, 13.56, z],
      b: V = [x - 0.15, y + 0.62, z + 0.34],
      c: V = [x + 0.29, y, z + 0.16];
    g.tri(a, b, [x - 0.18, y + 0.74, z + 0.21], steel);
    g.rod(a, b, 0.042, iron, 4);
    g.rod(b, c, 0.034, j % 4 === 0 ? brass : rubber, 4);
  }
}
