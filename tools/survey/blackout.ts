// Survey fixture only. Derelict crew-roll compartment, after the coupling fails. The dimensions, brushes,
// plate atlas, seal and light positions are the R20.1 authors' (79cdeb1, expeditionPlan, shiftKit, shiftHull,
// shiftDoors and shiftFailures). Keep just this static cut and the active failure, with no Expedition rules.
import type { Camera, Colour, FieldG, G, Picture, Point } from '../../client/src/mission/render/g.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { drawLettering } from '../../client/src/mission/keel/pixels.ts';
import { random } from '../../client/src/mission/operations/land.ts';
import { black, copper, dark, edge, iron, seed, steel, tint, wire } from '../../client/src/mission/wreck/kit.ts';
import { bone, brass, plate as steelBlue } from '../../client/src/mission/wreck/insignia.ts';
import { skin, tiles } from '../../client/src/mission/wreck/skins.ts';
import { tape, hand, tagBoard } from '../../client/src/mission/wreck/walkStamps.ts';
import { stamp } from '../../client/src/mission/wreck/stamps.ts';

type Side = 'N' | 'E' | 'S' | 'W';
const room = { x: 0, z: 0, w: 28, d: 28, h: 13 };
const deck = 0.5,
  wall = 0.7,
  opening = 6,
  gateHeight = 7.5,
  gateDepth = 0.65;
const half = gateDepth / 2;
const sides: readonly Side[] = ['N', 'E', 'S', 'W'];
const pair = [-1, 1] as const;

const inward = wall * 0.5;
const mouth = opening * 0.5;
const ice = '#8cf9ef',
  amber = '#ffb04e',
  alarm = '#ff5435';
const hues = { wreck: '#d68b45', cave: '#7acaca', derelict: '#398cb0' };
function wallKit(g: G, x: number, z: number, side: Side = 'N', floor = deck) {
  const i = sides.indexOf(side),
    yaw = (-Math.PI * i) / 2;
  const cos = [1, 0, -1, 0][i]!,
    sin = [0, 1, 0, -1][i]!;
  const p = (u: number, y: number, v: number): Point => [x + u * cos - v * sin, y + floor, z + u * sin + v * cos];
  const block = (u: number, y: number, v: number, w: number, h: number, d: number, col: Colour, tilt = 0, lean = 0) =>
    g.box(...p(u, y, v), w, h, d, col, yaw, tilt, lean);
  const bar = (a: Point, b: Point, r: number, col: Colour, n = 4) => g.rod(p(...a), p(...b), r, col, n);
  const panel = (
    c: Picture,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    uv?: readonly [number, number, number, number],
  ) => {
    const a = w / 2,
      b = h / 2;
    g.tile(c, p(u - a, y + b, v), p(u + a, y + b, v), p(u + a, y - b, v), p(u - a, y - b, v), uv);
  };
  const mat = (c: Picture, u: number, y: number, v: number, w: number, d: number) => {
    const a = w / 2,
      b = d / 2;
    g.tile(c, p(u - a, y, v - b), p(u + a, y, v - b), p(u + a, y, v + b), p(u - a, y, v + b));
  };
  return { g, p, block, bar, panel, mat, side };
}
type Kit = ReturnType<typeof wallKit>;

// The wreck already holds a cache for authored surfaces. These keys are restricted to the set of room types,
// finishes and signs. No position or mission seed can leave an extra canvas behind.
function canvas(id: string, w: number, h: number, paint: (b: OffscreenCanvasRenderingContext2D) => void) {
  const key = 'shift/' + id,
    old = tiles.get(key);
  if (old) return old;
  const c = new OffscreenCanvas(w, h),
    b = c.getContext('2d')!;
  b.imageSmoothingEnabled = false;
  paint(b);
  tiles.set(key, c);
  return c;
}
function enamel(text: string, col: string) {
  return canvas(text + '/' + col, 244, 48, (b) => {
    const r = random(30 + text.length);
    b.fillStyle = black;
    b.fillRect(0, 0, 244, 48);
    b.fillStyle = dark;
    b.fillRect(3, 3, 238, 42);
    b.fillStyle = col;
    b.fillRect(6, 6, 4, 36);
    b.fillRect(234, 6, 4, 36);
    const w = Math.min(206, (text.length * 6 - 1) * 4);
    drawLettering(b, text, col, (244 - w) / 2, 10, w, 28, false);
    for (let i = 0; i < 130; i++) {
      b.fillStyle = i % 4 ? '#04071155' : '#fff9d836';
      b.fillRect(Math.floor(r() * 243), Math.floor(r() * 46), 2, 1);
    }
  });
}

// Each plate carries an independent occlusion pass. Deck panels at the bulkhead receive its shadow,
// and at the floodlights they catch interrupted lines of reflected light.
function plate(kind: 'deck' | 'wall' | 'roof', variant: number, light: 'edge' | 'dim' | 'pool' | 'ember') {
  return canvas([kind, variant, light].join('/'), 128, 128, (b) => {
    b.drawImage(skin(kind, variant), 0, 0);
    const shadow = light === 'edge' ? '#0308119c' : light === 'dim' ? '#07102139' : '#04142512';
    b.fillStyle = shadow;
    b.fillRect(0, 0, 128, 128);
    if (light === 'pool' || light === 'ember') {
      const amber = light === 'ember',
        r = random(441 + variant);
      b.globalCompositeOperation = 'lighter';
      const v = kind === 'wall' ? 5 : 64;
      const fall = b.createRadialGradient(64, v, 0, 64, v, 91);
      fall.addColorStop(0, amber ? '#ff782747' : '#56d3ee39');
      fall.addColorStop(1, '#00000000');
      b.fillStyle = fall;
      b.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 68; i++) {
        const x = 64 + Math.floor((r() - 0.5) * 80),
          y = Math.floor(r() * 128);
        b.fillStyle = amber ? '#ff74371c' : '#83fffe17';
        b.fillRect(x, y, 1 + Math.floor(r() * 11), 1);
      }
    }
  });
}

function bulkhead(g: G, r: typeof room, side: Side) {
  const [x, , z] = wallKit(g, r.x, r.z, side).p(0, 0, -((side === 'N' || side === 'S' ? r.d : r.w) / 2 - inward));
  return wallKit(g, x, z, side);
}

function plating(k: Kit, a: number, b: number, h: number, id: number) {
  const site = 'derelict';
  const tone = '#b7b4c2';
  const { panel, block, bar } = k,
    n = Math.max(1, Math.round((b - a) / 3)),
    w = (b - a) / n;
  const m = (b + a) / 2;
  block(m, h / 2, -0.13, b - a + 0.02, h, 0.21, dark);
  for (let i = 0; i < n; i++) {
    const u = a + w * (i + 0.5),
      v = (i + id) % 4;
    panel(plate('wall', v, v === 1 ? 'pool' : 'dim'), u, 1.74, 0, w, 3.48);
    panel(plate('wall', (v + 2) % 4, 'edge'), u, 5.08, 0, w, 3.2);
    if (h > 6.68) panel(plate('roof', 0, 'dim'), u, 3.34 + h / 2, 0, w, h - 6.68);
    const t = u - w / 2 + 0.06;
    block(t, h / 2, 0.045, 0.18, h, 0.14, black);
    block(t, 1.74, 0.124, 0.077, 3.3, 0.049, iron);
    if (v === 1) {
      block(u, 2.99, 0.099, w * 0.75, 0.3, 0.2, black);
      block(u, 2.93, 0.21, w * 0.68, 0.11, 0.035, tone);
      for (const s of pair) block(u + s * w * 0.24, 2.93, 0.242, 0.05, 0.17, 0.031, iron);
    } else if (v === 2 && w > 2.2) {
      block(u, 1.05, 0.075, w * 0.57, 1.81, 0.134, dark);
      for (let j = 0; j < 8; j++) block(u, 0.6 + j * 0.15, 0.153, w * 0.44, 0.055, 0.09, iron, -0.35);
      block(u, 1.81, 0.155, w * 0.5, 0.055, 0.042, copper);
    }
    // Sealed plate, between ribs. Damage and fittings belong to this hull and its surroundings.
    if (v === 3 && w > 2.2) {
      block(u, 1.81, 0.06, 1.68, 1.24, 0.09, iron);
      for (const s of pair) {
        block(u + s * 0.68, 1.81, 0.14, 0.13, 1.55, 0.08, steel);
        for (const t of pair) block(u + s * 0.68, 1.81 + t * 0.66, 0.19, 0.089, 0.089, 0.05, black);
      }
      bar([u - 0.42, 1.48, 0.17], [u + 0.39, 2.13, 0.17], 0.057, black);
    }
    if (v === 0 && w > 1.7) bar([t + 0.13, h - 0.42, 0.42], [t + 0.13, h - 1.94, 0.08], 0.13, steelBlue);
  }
  block(m, 0.16, 0.08, b - a, 0.32, 0.16, black);
  block(m, 0.31, 0.16, b - a, 0.065, 0.068, edge);
  block(m, 3.47, 0.09, b - a, 0.34, 0.19, dark);
  block(m, 3.5, 0.19, b - a, 0.11, 0.065, hues[site]);
  block(m, 3.35, 0.18, b - a, 0.028, 0.059, brass);
  block(m, 6.62, 0.28, b - a, 0.33, 0.57, iron);
  bar([a, 6.21, 0.25], [b, 6.21, 0.25], 0.161, tint(hues[site], 0.52), 6);
}

function portal(k: Kit, h: number, label: string, site: 'derelict', id: number) {
  const { panel, bar, block, mat } = k;
  if (h > gateHeight) block(0, (gateHeight + h) / 2, -inward, mouth * 2, h - gateHeight, inward * 2, dark);
  // Cap the return between the compartment's inner face and the start of the narrower passage.
  for (const s of pair) block(s * (mouth + inward), gateHeight / 2, -inward, inward * 2, gateHeight, inward * 2, dark);
  const y = Math.min(h - 0.47, gateHeight + 0.47);
  block(0, y, 0.17, mouth * 2 + 0.83, 0.98, 0.48, black);
  panel(enamel(label.replaceAll('’', "'"), bone), 0, y, 0.42, 4.06, 0.84);
  for (const s of pair) {
    block(s * (mouth + 0.36), 3.73, 0.14, 0.72, 7.46, 0.57, dark);
    block(s * (mouth + 0.4), 3.64, 0.47, 0.35, 7.28, 0.14, edge);
    block(s * (mouth + 0.41), 0.87, 0.56, 0.54, 1.74, 0.11, steelBlue);
    block(s * (mouth + 0.33), 1.67, 0.64, 0.5, 0.13, 0.084, brass);
    block(s * (mouth + 0.16), 2.93, 0.57, 0.098, 1.88, 0.031, ice);
    block(s * (mouth + 0.19), 6.44, 0.56, 0.21, 1.45, 0.091, hues[site]);
    bar([s * (mouth + 0.82), 6.09, 0.42], [s * (mouth - 0.34), 7.67, 0.49], 0.2, iron);
    panel(enamel(String(id + 1).padStart(2, '0'), ice), s * (mouth + 1.85), 1.97, 0.25, 1.72, 0.63);
    for (let j = 0; j < 3; j++) block(s * (mouth - 0.25), 0.014, 0.57 + j * 0.48, 0.13, 0.016, 0.26, amber);
  }
  mat(tape(), 0, 0.013, 0.27, 2 * mouth, 0.42);
  mat(stamp(3), 0, 0.012, 1.48, 1.31, 1.52);
}

function slabs(k: Kit, w: number, d: number, h: number, id: number, corridor = false) {
  const { mat, block } = k;
  const n = Math.ceil(w / 2.73),
    m = Math.ceil(d / 2.73),
    u = w / n,
    v = d / m;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const x = u * (i + 0.5) - w / 2,
        z = v * (j + 0.5) - d / 2;
      const edge = i === 0 || i === n - 1 || (!corridor && (j === 0 || j === m - 1));
      const lit =
        (!corridor && Math.abs(z) < 3 && Math.abs(x) < 2.5) || Math.abs(z + d / 2) < 2.51 || (corridor && j % 3 === 1);
      const t = 'pool';
      const variant = (i + 3 * j + id) % 4;
      const base = plate('deck', variant, lit ? t : edge ? 'edge' : 'dim');
      mat(base, x, 0, z, u, v);
    }
  block(0, h + 0.13, 0, w + 0.2, 0.26, d + 0.2, black);
  const p = Math.ceil(w / 4),
    q = Math.ceil(d / 4);
  for (let i = 0; i < p; i++)
    for (let j = 0; j < q; j++)
      mat(plate('roof', 0, 'edge'), w * ((i + 0.5) / p - 0.5), h - 0.019, d * ((j + 0.5) / q - 0.5), w / p, d / q);
}

function crown(g: G, r: typeof room, id: number) {
  const k = wallKit(g, r.x, r.z),
    { block, p, bar } = k;
  const random = seed(id),
    { h, d, w } = r;
  const hue = ice;
  const n = Math.max(2, Math.floor(d / 5.4));
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) * d) / n - d / 2;
    block(0, h - 0.24, z, w, 0.41, 0.51, iron);
    block(0, h - 0.49, z, w, 0.16, 0.73, dark);
    block(0, h - 0.59, z, w * 0.92, 0.041, 0.55, steelBlue);
    for (const side of pair) {
      const u = side * (w / 2 - 0.5);
      bar([u, h - 2.54, z], [u * 0.68, h - 0.28, z], 0.196, iron);
      block(u * 0.67, h - 0.57, z, 2.26, 0.25, 0.39, black);
      block(u * 0.67, h - 0.72, z, 2.14, 0.071, 0.36, hue);
    }
  }
  for (const s of pair) {
    const x = w * 0.267 * s,
      v = d / 2 - 0.43,
      level = h - 1.21;
    bar([x, level, -v], [x, level, v], 0.21, steelBlue, 6);
    bar([x + 0.36, level, -v], [x + 0.36, level, v], 0.09, iron, 5);
    for (let i = 0; i < n; i++) {
      const near = ((i + 0.12) * d) / n - v;
      const far = ((i + 0.92) * d) / n - v;
      const droop = Math.min(2.76, level - 4.84) * (0.29 + random() * 0.71);
      wire(
        g,
        Array.from({ length: 6 }, (_, j) =>
          p(x + 0.32, level - Math.sin((j * Math.PI) / 5) * droop, near + ((far - near) * j) / 5),
        ),
        0.041,
        black,
      );
    }
  }
}

const captions = { roll: 'CREW ROLL' };
function frame(k: Kit, open: boolean) {
  const { block, panel } = k;
  const col = open ? ice : alarm;
  block(0, gateHeight - 0.28, half + 0.18, mouth * 2, 0.53, 0.58, black);
  block(0, gateHeight - 0.31, half + 0.49, 3.12, 0.123, 0.049, col);
  block(0, 0.011, half + 0.05, 2 * mouth, 0.018, 0.27, black);
  block(0, 0.025, half + 0.09, 2 * mouth, 0.014, 0.045, steel);
  for (const side of pair) {
    const u = side * (mouth - 0.084);
    block(u, gateHeight / 2, half + 0.3, 0.168, gateHeight, 0.23, black);
    block(u, 1.94, half + 0.43, 0.09, 1.86, 0.052, col);
    block(u, 4.91, half + 0.43, 0.073, 3.18, 0.061, steel);
    for (const y of [0.5, 3.11, 6.69]) {
      block(u, y, half + 0.4, 0.28, 0.26, 0.23, iron);
      block(u, y, half + 0.52, 0.19, 0.07, 0.032, brass);
    }
    panel(tape(), side * 2.23, gateHeight - 0.31, half + 0.483, 1.03, 0.13);
    for (let i = 0; i < 3; i++) block(side * (2.66 - i * 0.21), 0.028, half + 0.04, 0.1, 0.012, 0.115, col);
  }
}

// Keep the old enamel, worn stripes and prints. Each half of the sign and its backing rides
// its own leaf. The jambs overlap their edges throughout the full stroke on both faces.
function leaf(k: Kit, kind: 'roll', side: number, offset: number, open: boolean) {
  const { block, panel, bar } = k;
  const u = (v: number) => side * (offset + v);
  const col = open ? ice : alarm;
  const uv = side < 0 ? ([0, 0, 0.5, 1] as const) : ([0.5, 0, 1, 1] as const);
  block(u(mouth * 0.5), 3.68, half + 0.016, mouth - 0.24, 6.97, 0.032, iron);
  for (const y of [1.48, 4.08, 6.21]) {
    block(u(mouth * 0.5), y, half + 0.044, mouth - 0.53, 1.78, 0.036, black);
    panel(skin('wall', y > 3 ? 2 : 1), u(mouth * 0.5), y, half + 0.071, mouth - 0.71, 1.62);
  }
  for (let j = 0; j < 3; j++) {
    const y = 3.14 + j * 1.19;
    bar([u(2.68), y + 0.83, half + 0.06], [u(0.31), y, half + 0.06], 0.092, dark);
    bar([u(2.68), y + 0.87, half + 0.14], [u(0.31), y + 0.04, half + 0.14], 0.029, brass);
  }
  block(u(0.124), 3.68, half + 0.053, 0.22, 7.01, 0.106, steel);
  block(u(0.056), 3.68, half + 0.114, 0.042, 6.82, 0.016, col);
  block(u(0.76), 1.54, half + 0.093, 0.56, 0.31, 0.062, black);
  block(u(0.76), 1.54, half + 0.134, 0.46, 0.161, 0.028, col);
  block(u(1.118), 2.56, half + 0.09, 2.236, 1.14, 0.14, black);
  panel(enamel(open ? '<<<  >>>' : captions[kind], open ? ice : amber), u(1.02), 2.58, half + 0.17, 2.04, 0.89, uv);
  panel(tape(), u(1.3975), 0.57, half + 0.14, 2.795, 0.23, uv);
  if (side === -1) panel(hand(2), u(1.39), 1.61, half + 0.083, 0.45, 0.65);
}

const unit = (x: number) => Math.min(1, Math.max(0, x));
function fittings(k: Kit) {
  const r = room;
  for (const s of pair) {
    {
      k.bar([9.3, r.h, s * 3.6], [9.3, 5.1, s * 0.73], 0.26, iron, 8);
      k.bar([9.3, 5.1, s * 0.73], [10.17, 4.06, s * 0.19], 0.204, steel, 8);
      k.block(10.21, 4.1, s * 0.19, 0.57, 0.62, 0.22, black);
    }
    k.block(s * 4.3, 5.49, 0, 1.19, 0.18, 0.43, black);
    k.bar([s * 4.3, 5.43, 0], [s * 4.3, r.h, 0], 0.05, black);
    for (const b of pair) {
      const x = s * 9.05,
        z = b * 9.05;
      k.block(x, 6.1, z, 1.25, 0.19, 0.38, black);
      k.bar([x, 6.14, z], [x, r.h, z], 0.071, iron);
    }
  }
}

function vacuum(k: Kit, age: number | undefined, t: number) {
  const pressure = age === undefined ? 0 : unit(age / 5) * unit(1 - age / 22);
  if (age === undefined) k.block(10.21, 4.1, 0, 0.59, 0.64, 0.22, copper);
  if (!pressure) return;
  for (let i = 0; i < 64; i++) {
    const v = (i * 0.681 + t * (0.22 + 0.01 * (i % 8))) % 1;
    const a = i + v * 4;
    const x = -10 + 20 * v * v;
    const y = 4 + (1 - v) * Math.sin(a) * 3.15,
      z = (1 - v) * Math.cos(a) * 8;
    const w = pressure * unit((1 - v) * 12) * unit(v * 9);
    if (i % 5 === 0) k.block(x, y, z, 0.27 * w, 0.017, 0.13 * w, bone, a, a * 3);
    else k.bar([x, y, z], [x + 0.87 * w, y, z * 0.962], 0.012 * w, ice);
  }
  k.g.glow(...k.p(10.1, 4, 0), 3.5, ice, pressure * 0.57);
}

function power(g: G, t: number, steady: boolean) {
  const k = wallKit(g, 0, 0);
  if (steady) t = 0;
  else vacuum(k, 4, t);
  const strength = 0.44 + 0.19 * Math.sin(t * 3.7);
  for (const s of pair) {
    k.block(s * 4.3, 5.34, 0, 1.05, 0.18, 0.36, alarm);

    g.glow(...k.p(s * 4.3, 5.19, 0), 3.5, alarm, strength);
    g.light(...k.p(s * 4.3, 4.62, 0), alarm, strength * 2, 8);
  }
  for (const s of pair) {
    for (const b of pair) {
      const x = s * 9.05,
        z = b * 9.05;
      k.block(x, 6.04, z, 1.09, 0.14, 0.39, amber);
      g.glow(...k.p(x, 6, z), 3.6, amber, 0.45);
    }
  }
}

// The crew-roll bank, table, stretcher and locker, with their original dimensions (shiftStores).
function cabinet({ block, panel, mat }: Kit, w: number, d: number, h: number, roll: boolean, id: number) {
  const face = d * 0.5;
  block(0, h * 0.4, 0, w - 0.18, h * 0.8, d - 0.12, dark);
  block(0, h - 0.22, -0.06, w, 0.44, d - 0.17, iron);
  block(0, 0.15, 0, w, 0.3, d, black);
  mat(skin('seam', 2), 0, h + 0.005, 0, w * 0.87, d * 0.6);
  for (const s of pair) {
    block(s * w * 0.287, 0.76, face - 0.09, w * 0.368, 1.01, 0.176, steelBlue);
    block(s * w * 0.281, 0.76, face + 0.011, w * 0.301, 0.95, 0.04, black);
    if (roll) {
      for (let j = 0; j < 4; j++) {
        const y = 0.453 + j * 0.208;
        block(s * w * 0.281, y, face + 0.041, w * 0.28, 0.182, 0.049, iron);
        block(s * w * 0.281, y, face + 0.077, w * 0.1, 0.045, 0.046, steel);
      }
    } else {
      panel(skin('seam', id % 3), s * w * 0.281, 0.76, face + 0.038, w * 0.27, 0.84);
      block(s * w * 0.281, 1.21, face + 0.056, w * 0.278, 0.067, 0.081, edge);
    }
    block(s * (w * 0.5 - 0.095), h * 0.49, 0, 0.19, h * 0.98, d, edge);
    block(s * (w * 0.5 - 0.081), h * 0.64, 0.062, 0.173, 0.23, d - 0.04, brass);
  }
  const count = roll ? 2 : 3,
    span = (w - 0.41) / count;
  for (let i = 0; i < count; i++) {
    const x = span * (0.5 + i - count / 2),
      y = h - 0.315;
    block(x, y, face - 0.079, span - 0.021, 0.54, 0.14, black);
    panel(roll ? tagBoard() : skin('screen', (id + i) % 3), x, y, face + 0.001, span - 0.082, 0.469);
    for (let j = 0; j < 4; j++)
      block(x - span * 0.31 + 0.105 * j, y - 0.314, face + 0.028, 0.057, 0.038, 0.035, j === id % 4 ? amber : steel);
  }
  panel(skin('wall', id % 4), 0, 0.83, -face + 0.048, w - 0.28, 1.3);
  if (!roll) {
    // Service plugs are recessed below the lower edge of the screens.
    panel(stamp(11), 0, 0.86, face - 0.045, 0.52, 0.93);
    for (const s of pair) block(0.34 * s, 0.83, face - 0.012, 0.062, 0.93, 0.106, copper);
  }
}

function bunk({ block, bar }: Kit, w: number, d: number, h: number) {
  const cloth = '#565958',
    sheet = '#555a5a';
  block(0, h * 0.46, 0, w - 0.04, h * 0.34, d - 0.04, iron);
  block(0, h * 0.67, 0, w - 0.18, h * 0.31, d - 0.15, cloth);
  block(w * 0.33, h * 0.85, 0, w * 0.187, 0.124, d * 0.74, '#c6bda3', -0.042, 0.065);
  for (let i = 0; i < 5; i++)
    block(
      -w * 0.338 + i * 0.284,
      h - 0.116,
      0,
      0.281,
      0.166,
      d * 0.91,
      tint(sheet, 0.8 + i * 0.054),
      0.013,
      -0.06 + i * 0.017,
    );
  for (const s of pair) {
    block(s * (w * 0.5 - 0.19), 0.15, 0, 0.22, 0.3, d * 0.88, dark);
    bar([-w * 0.49, h - 0.082, d * 0.455 * s], [w * 0.49, h - 0.082, d * 0.455 * s], 0.034, steel, 6);
    for (const side of pair) block(side * w * 0.46, h * 0.72, s * d * 0.453, 0.067, h * 0.54, 0.078, edge);
    block(0.02, h * 0.44, s * (d * 0.5 - 0.01), 0.37, 0.12, 0.05, '#e3a348');
  }
}

function stack({ block, panel, mat }: Kit, w: number, d: number, h: number, id: number) {
  const r = random(id),
    div = w / 4;
  block(0, h * 0.5, 0, w - 0.084, h, d - 0.068, black);
  for (const s of pair) {
    block(s * w * 0.479, h * 0.5, 0, 0.12, h, d, edge);
    block(s * w * 0.239, h * 0.5, 0, 0.062, h, d, iron);
  }
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * div,
      f = d / 2,
      open = (i + id) % 5 === 2;
    const col = open ? black : tint(steelBlue, 0.9 + r() * 0.31);
    block(x, h * 0.49, f - 0.015, div - 0.09, h - 0.24, 0.04, col);
    block(x, h * 0.5, -f + 0.015, div - 0.056, h - 0.17, 0.04, col);
    if (open) {
      for (const j of [0, 1, 2]) {
        block(x, 0.39 + 0.76 * j, f + 0.011, div - 0.17, 0.47, 0.04, j === 0 ? iron : '#494138');
        block(x, 0.46 + 0.76 * j, f + 0.043, div * 0.75, 0.071, 0.039, dark);
        block(x, 0.69 + 0.76 * j, f + 0.018, div * 0.86, 0.076, 0.054, edge);
      }
    } else {
      panel(skin('seam', i % 2), x, h - 0.68, f + 0.021, div * 0.67, 0.43);
      block(x, h - 0.444, f + 0.041, div * 0.67, 0.044, 0.074, edge);
      block(x + div * 0.267, h * 0.53, f + 0.049, 0.057, 0.28, 0.078, steel);
      block(x, h - 0.284, f + 0.037, 0.42, 0.129, 0.047, i === 2 ? hues.derelict : edge);
      if (i === 1 || i === 2) panel(hand(i), x, h * 0.47, f + 0.046, 0.365, 0.47);
    }
  }
  mat(skin('seam', 0), 0, h + 0.005, 0, w * 0.77, d * 0.73);
  const tag = 'SHIFT 03';
  panel(enamel(tag, bone), 0, h - 0.182, d / 2 + 0.072, 1.46, 0.257);
}

function table({ block, mat }: Kit, w: number, d: number, h: number) {
  block(0, h - 0.113, 0, w, 0.14, d, steel);
  block(0, h - 0.045, 0, w - 0.091, 0.061, d - 0.091, iron);
  for (const s of pair) {
    block(s * w * 0.34, h * 0.44, 0, 0.18, h * 0.88, d * 0.85, dark);
    block(s * w * 0.34, 0.071, 0, 0.41, 0.142, d * 0.96, edge);
    mat(tagBoard(), s * 0.86, h + 0.041, -0.23, 0.84, 0.47);
    block(s * 0.64, h + 0.028, 0.44, 0.41, 0.065, 0.043, hues.derelict);
  }
}

function roomBatch(g: G) {
  const k = wallKit(g, 0, 0);
  slabs(k, room.w, room.d, room.h, 6);
  crown(g, room, 6);
  for (const [i, side] of sides.entries()) {
    const wall = bulkhead(g, room, side);
    const extent = room.w / 2;
    if (side !== 'N') {
      plating(wall, -extent, extent, room.h, i + 4);
      continue;
    }
    plating(wall, -extent, -mouth, room.h, 5);
    plating(wall, mouth, extent, room.h, 9);
    portal(wall, room.h, 'NIGHT DISPATCH', 'derelict', 6);
    const seal = wallKit(g, 0, -room.d / 2 - 0.42);
    frame(seal, false);
    seal.block(0, gateHeight / 2, 0, 2 * mouth, gateHeight, gateDepth, dark);
    for (const sign of pair) leaf(seal, 'roll', sign, 0, false);
  }
  cabinet(wallKit(g, -6.1, -6.9), 3.5, 1.3, 1.8, true, 3);
  table(wallKit(g, 6.3, -6), 3.5, 1.65, 0.97);
  bunk(wallKit(g, 7.3, 5.4, 'S'), 2.7, 1.3, 0.95);
  stack(wallKit(g, -5.6, 6.1, 'W'), 3.2, 1.5, 2.7, 7);
  fittings(k);
}

export function blackoutEye(fov = EYE_FOV): Camera {
  return { x: -2.05, y: deck + 1.61, z: 6.9, yaw: 0.16, pitch: 0.11, fov, sheltered: true };
}

export function drawBlackout(g: FieldG, eye: Camera, t: number, steady: boolean) {
  g.begin({ ...eye, sheltered: true, steadyLeaves: steady, skyTime: t }, false);
  g.cache('survey-blackout', () => roomBatch(g), 'derelict-roll-1', 'visible');
  power(g, t, steady);
  g.end();
}
