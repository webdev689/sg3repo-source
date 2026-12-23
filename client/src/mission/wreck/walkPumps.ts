// The Pumps' long walk: a valve wall and its gauges, a joint still venting, water that found its way down the deck,
// a spare impeller chained to the wall, and the feeds that run on to the power bay.
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { along, crown, deckMark, fitting, mount, over } from './ductMount.ts';
import { bone, brass, plate, verdigris } from './insignia.ts';
import { TAU, black, copper, dark, edge, iron, roomLight, seed, steel, warm, wire } from './kit.ts';
import type { Life, Piece } from './walk.ts';
import { searchMark, markLife } from './walkMarks.ts';
import { puddle } from './walkStamps.ts';

const red = '#c8463a',
  valveZ = 279.88,
  jointZ = 279.2,
  sweatZ = 256.4,
  poolZ = 227.4;

const dials = [
  [-0.98, 2.62, 0.6],
  [-0.3, 2.62, 2.2],
  [0.38, 2.62, 3.9],
] as const;

function valves(g: G) {
  const at = mount(valveZ, -1);
  const { sheet, slab, bar, disc } = fitting(g, at);
  for (const [i, y] of [0.72, 1.24, 1.76].entries()) {
    bar(-1.82, y, 0.12, 1.82, y, 0.12, 0.078, i === 1 ? copper : iron, 8);
    for (const u of [-1.5, -0.1, 1.4]) {
      bar(u - 0.05, y, 0.12, u + 0.05, y, 0.12, 0.112, plate, 8);
      slab(u, y - 0.16, 0.09, 0.14, 0.1, dark);
    }
  }
  // Two hand wheels. Somebody closed one of them as far as it would go, and left the bar in it.
  for (const [u, y, c] of [
    [-0.85, 1.24, red],
    [0.72, 1.76, brass],
  ] as const) {
    bar(u, y, 0.13, u, y, 0.215, 0.05, steel, 6);
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10,
        b = a + TAU / 10;
      const e = (q: number, r: number) => [u + Math.cos(q) * r, y + Math.sin(q) * r, 0.215] as const;
      bar(...e(a, 0.27), ...e(b, 0.27), 0.022, c, 5);
      if (i % 2 === 0) bar(u, y, 0.215, ...e(a, 0.27), 0.015, c, 4);
    }
  }
  bar(-1.2, 1.62, 0.215, -0.72, 1.06, 0.225, 0.021, steel, 5);
  slab(-0.3, 2.62, 2.2, 0.72, 0.08, dark);
  for (const [u, y] of dials) {
    disc(u, y, 0.285, 0.12, steel);
    disc(u, y, 0.245, 0.124, bone);
    for (let i = 0; i <= 8; i++) {
      const a = -0.6 + (i * (Math.PI + 1.2)) / 8;
      const p = (r: number) => [u + Math.cos(a) * r, y + Math.sin(a) * r, 0.128] as const;
      bar(...p(0.17), ...p(0.22), i > 5 ? 0.011 : 0.006, i > 5 ? red : black, 3);
    }
  }
  sheet(1.42, 2.52, 0.62, 0.9, 0.05, 11);
}

function levers(g: G) {
  const { sheet, slab, bar } = fitting(g, mount(valveZ, 1));
  slab(0, 1.62, 2.5, 1.02, 0.09, iron);
  sheet(0, 2.2, 2.5, 0.12, 0.1, 12);
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) * 0.39,
      down = i !== 3;
    sheet(u, 1.62, 0.13, 0.72, 0.094, black);
    bar(u, 1.62, 0.095, u, 1.62 + (down ? -0.26 : 0.26), 0.2, 0.026, steel, 5);
    bar(u, 1.62 + (down ? -0.24 : 0.24), 0.2, u, 1.62 + (down ? -0.34 : 0.34), 0.21, 0.035, down ? red : verdigris, 6);
    // Each closed lever still wears its red tag. The open one's is on the deck.
    if (down) sheet(u + 0.07, 1.14, 0.11, 0.19, 0.12, red);
    sheet(u, 2.05, 0.09, 0.05, 0.096, down ? '#5a2a26' : '#9fe0c4');
  }
  deckMark(g, puddle(0), -0.7, 278.9, 1.9, 1.2, 0.3);
}

function headers(g: G) {
  // Twin mains under the crown, and the joint that let go.
  for (const [k, r, c] of [
    [-0.95, 0.12, copper],
    [-0.62, 0.075, iron],
  ] as const) {
    let last: Point | undefined;
    for (const z of [283.6, 281, 279.4, 278.2, 276.6]) {
      const p = over(z, k, crown(section(z)!) - 0.24);
      if (last) g.rod(last, p, r, c, 8);
      g.rod(over(z - 0.04, k, p[1]), over(z + 0.04, k, p[1]), r + 0.035, plate, 8);
      last = p;
    }
  }
  const burst = over(jointZ, -0.95, crown(section(jointZ)!) - 0.24);
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    const p = (q: number, r: number, d: number): Point => [
      burst[0] + Math.cos(q) * r,
      burst[1] + Math.sin(q) * r,
      burst[2] + d,
    ];
    g.tri(p(a, 0.12, 0), p(a + 0.7, 0.12, 0), p(a + 0.35, 0.21, i % 2 ? 0.1 : -0.08), i % 2 ? copper : black);
  }
}

function sweat(g: G) {
  const at = mount(sweatZ, 1);
  const { slab, bar } = fitting(g, at);
  bar(-1.15, 2.34, 0.1, 1.15, 2.34, 0.1, 0.07, copper, 8);
  bar(-0.95, 2.34, 0.1, -0.95, 0.4, 0.1, 0.05, iron, 7);
  // A repair on a repair: a clamp, a wrap of tape, and a tin hung under both.
  for (const u of [-0.22, 0.16]) bar(u, 2.34, 0.1, u + 0.07, 2.34, 0.1, 0.105, steel, 8);
  for (let i = 0; i < 4; i++)
    bar(-0.14 + i * 0.07, 2.34, 0.1, -0.1 + i * 0.07, 2.34, 0.1, 0.084 + (i % 2) * 0.01, '#9c8f72', 8);
  wire(g, [at(-0.1, 2.28, 0.1), at(-0.09, 1.95, 0.13), at(0.02, 1.8, 0.13)], 0.009, steel);
  wire(g, [at(0.14, 2.28, 0.1), at(0.13, 1.95, 0.13), at(0.02, 1.8, 0.13)], 0.009, steel);
  bar(0.02, 1.62, 0.13, 0.02, 1.8, 0.13, 0.085, '#6e4a37', 9);
  bar(0.02, 1.795, 0.13, 0.02, 1.8, 0.13, 0.07, '#17303a', 9);
  slab(0.86, 1.44, 0.42, 0.66, 0.1, plate);
  const s = section(sweatZ)!;
  deckMark(g, puddle(1), s.r - 0.95, sweatZ, 1.4, 1.1, 0.8);
}

function impeller(g: G) {
  const at = mount(220.6, -1);
  const { bar, disc } = fitting(g, at);
  const [u, y, r] = [0, 1.24, 1.02];
  disc(u, y, r, 0.08, iron, 0, 20);
  disc(u, y, r - 0.1, 0.1, black, 0.08, 20);
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.2;
    const p = (q: number, m: number, d: number) => at(u + Math.cos(q) * m, y + Math.sin(q) * m, d);
    const c = i === 5 ? copper : i % 2 ? steel : edge;
    if (i === 2) {
      // The blade that broke, and the reason it is off its shaft.
      g.tri(p(a, 0.2, 0.2), p(a + 0.5, 0.24, 0.1), p(a + 0.3, 0.5, 0.15), c);
      continue;
    }
    g.quad(p(a, 0.2, 0.21), p(a - 0.1, r - 0.03, 0.17), p(a + 0.36, r - 0.05, 0.1), p(a + 0.5, 0.22, 0.11), c);
  }
  disc(u, y, 0.2, 0.215, brass, 0.08, 10);
  disc(u, y, 0.09, 0.225, dark, 0.2, 8);
  wire(
    g,
    [at(-0.92, 2.72, 0.03), at(-0.5, 2.06, 0.16), at(0.1, 1.62, 0.2), at(0.62, 2.02, 0.16), at(0.98, 2.66, 0.03)],
    0.03,
    steel,
  );
  for (const k of [-0.92, 0.98]) bar(k, 2.7, 0, k, 2.7, 0.1, 0.06, dark, 6);
}

function pool(g: G) {
  deckMark(g, puddle(0), 0.35, poolZ, 3.3, 2.5, 0.72);
  deckMark(g, puddle(1), -1.5, poolZ + 2.6, 1.6, 1.1, 0.2);
  // A cable tray let go at one end and stopped short of head height.
  const a = over(231.2, -1.2, crown(section(231.2)!) - 0.1),
    b = over(226.2, 0.9, 3.72);
  const r = seed(2264);
  for (const k of [-0.16, 0.16]) g.rod([a[0] + k, a[1], a[2]], [b[0] + k, b[1], b[2]], 0.025, steel, 4);
  for (let i = 1; i < 9; i++) {
    const f = i / 9;
    const p = (k: number): Point => [a[0] + (b[0] - a[0]) * f + k, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    g.rod(p(-0.17), p(0.17), 0.014, edge, 4);
    if (i % 3 === 1)
      g.rod(p(0.1), [p(0.1)[0], section(p(0)[2])!.y + crown(section(p(0)[2])!), p(0.1)[2]], 0.01, black, 4);
  }
  for (let i = 0; i < 4; i++) {
    const k = -0.12 + i * 0.08;
    wire(
      g,
      [
        [a[0] + k, a[1] + 0.03, a[2]],
        [b[0] + k, b[1] + 0.04, b[2]],
        [b[0] + k * 2 + r() * 0.2, b[1] - 0.2, b[2] - 0.24],
      ],
      0.02,
      i === 2 ? copper : black,
    );
  }
}

const feeds = [
  [-1, 217.6, 204.4],
  [1, 211.6, 204.4],
] as const;

function feedRuns(g: G) {
  for (const [side, z0, z1] of feeds) {
    const zs = [z0, 215.9, 214, 211.6, 208, z1].filter((z) => z <= z0);
    for (let i = 0; i < 4; i++)
      wire(
        g,
        zs.map((z) => along(z, side, 2.42 + i * 0.15, 0.09)),
        0.052,
        i === 1 ? copper : i === 3 ? '#4a3a26' : dark,
      );
    for (let z = z0 - 0.7; z > z1; z -= 1.7) {
      const { slab } = fitting(g, mount(z, side));
      slab(0, 2.64, 0.12, 0.72, 0.17, edge);
      slab(0, 2.95, 0.1, 0.05, 0.19, brass);
    }
  }
}

export const pumps: readonly Piece[] = [
  { z: valveZ, draw: valves },
  { z: valveZ, draw: levers },
  { z: valveZ, draw: headers },
  { z: 263.2, draw: (g) => searchMark(g, 263.2, -1, 0) },
  { z: sweatZ, draw: sweat },
  { z: poolZ, draw: pool },
  { z: 220.6, draw: impeller },
  { z: 211, draw: feedRuns },
];

/** A drop every `every` seconds from `from` to the deck, and the ring it leaves. */
function drop(g: G, [x, y, z]: Point, deck: number, t: number, every: number) {
  const age = t % every,
    fall = Math.sqrt((y - deck) / 4.9);
  if (age < fall) {
    const h = y - 4.9 * age * age;
    g.rod([x, h, z], [x, h + 0.07, z], 0.009, '#a9d3d8', 4);
    return;
  }
  const u = (age - fall) / 0.8;
  if (u > 1) return;
  const r = 0.05 + u * 0.42;
  for (let i = 0; i < 12; i++) {
    const p = (k: number, q: number): Point => {
      const a = (k * TAU) / 12;
      return [x + Math.cos(a) * q, deck + 0.022, z + Math.sin(a) * q * 0.8];
    };
    const w = 0.012 * (1 - u);
    g.quad(p(i, r), p(i + 1, r), p(i + 1, r + w), p(i, r + w), '#6f98a1');
  }
}

/** Needles that will not settle, the venting joint, drops into standing water, and the load moving to the power bay. */
export const pumpsLife: Life = (g, t, _far, steady) => {
  const near = (z: number, r: number) => Math.abs(g.cam.z - z) < r;
  if (near(valveZ, 15)) {
    const at = mount(valveZ, -1);
    for (const [i, [u, y, a]] of dials.entries()) {
      const q =
        a * 0.72 -
        0.4 +
        0.07 * Math.sin(t * (11 + i * 3)) * Math.max(0, Math.sin(t * 0.8 + i)) +
        0.09 * Math.sin(t * 0.5 + i * 2);
      const p = (r: number, d: number) => at(u + Math.cos(q) * r, y + Math.sin(q) * r, d);
      g.rod(p(-0.05, 0.136), p(0.19, 0.136), 0.009, i === 2 ? red : black, 4);
      g.rod(at(u, y, 0.13), at(u, y, 0.15), 0.024, black, 7);
    }
    const s = section(jointZ)!;
    const [x, y, z] = over(jointZ, -0.95, crown(s) - 0.3);
    // One long breath, a cough, then the pressure builds again.
    const breath = steady ? 0.55 : Math.max(0, Math.sin(t * 0.74)) ** 0.6;
    for (let i = 0; i < 11; i++) {
      const u = steady ? i / 11 : (t * 0.66 + i / 11) % 1;
      const lean = 0.17 * Math.sin(u * 6 + t * 1.3);
      g.glow(
        x + 0.12 + u * 0.62 + lean * u,
        y - 0.1 - u * 1.35,
        z - u * 0.3,
        0.3 + 1.35 * u,
        '#b4c4c2',
        0.46 * breath * (1 - u) ** 1.1,
      );
    }
    roomLight(g, x + 0.5, s.y + 3.2, z, warm, 0.5 * Math.max(0, 1 - Math.abs(g.cam.z - jointZ) / 5), 5);
  }
  markLife(g, 263.2, -1, 0.9, t);
  if (!steady && near(sweatZ, 12)) drop(g, mount(sweatZ, 1)(0.24, 2.24, 0.1), section(sweatZ)!.y, t, 1.9);
  if (near(poolZ, 15)) {
    const b = over(226.2, 0.9, 3.5);
    const deck = section(226.2)!.y;
    if (!steady) {
      drop(g, [b[0], b[1], b[2]], deck, t, 1.36);
      drop(g, [b[0] - 1.1, deck + 4.3, b[2] + 1.2], section(b[2] + 1.2)!.y, t + 0.5, 2.3);
    }
    const [x, y, z] = over(228.6, -0.2, 4.2);
    g.glow(x, y, z, 1.4, warm, 0.16);
  }
  if (near(210, 15))
    for (const [side, z0, z1] of feeds)
      for (let k = 0; k < 3; k++) {
        const f = steady ? 0.2 + k * 0.3 : (t * 0.34 + k / 3 + (side > 0 ? 0.17 : 0)) % 1;
        g.glow(...along(z0 + (z1 - z0) * f, side, 2.57, 0.15), 0.62, '#ffb65c', 0.52 * Math.sin(Math.PI * f));
      }
};
