// The steelworks common to all three sites. A wreck's egress is a launch gallery. In the mine the same
// opening is braced against a hanging seam. The derelict still has the shutters up on the observation bay.
import type { G, Point } from '../render/g.ts';
import { black, copper, dark, edge, iron, seed, steel, tint, wire } from '../wreck/kit.ts';
import { bone, brass, plate as steelBlue } from '../wreck/insignia.ts';
import { spike } from '../wreck/crystal.ts';
import { stamp } from '../wreck/stamps.ts';
import { wells } from './shiftLookthrough.ts';
import { inspection, serviceMouth } from './shiftWell.ts';
import { timeClock } from './shiftClock.ts';
import { tape, toolShadows } from '../wreck/walkStamps.ts';
import { gateHeight, type ExpeditionPlan, type Room, type Side, type Site } from './expeditionPlan.ts';
import { windowFrame } from './shiftGlass.ts';
import { tier } from './shiftStrata.ts';
import { frozen, wet } from './shiftReveal.ts';
import { windowBay, weather } from './shiftVistas.ts';
import { fault, stone } from './shiftCave.ts';
import {
  amber,
  dispatch,
  enamel,
  hues,
  ice,
  inward,
  type Kit,
  mouth,
  pair,
  plate,
  shale,
  sides,
  wallKit,
} from './shiftKit.ts';

export function bulkhead(g: G, r: Room, side: Side) {
  const [x, , z] = wallKit(g, r.x, r.z, side).p(0, 0, -((side === 'N' || side === 'S' ? r.d : r.w) / 2 - inward));
  return wallKit(g, x, z, side);
}

// Each wall ends at a collar, with the exposed edge riveted flush into the opening.
export function plating(k: Kit, a: number, b: number, h: number, plan: ExpeditionPlan, id: number) {
  const { site, variant } = plan;
  const tone = weather(plan)[0];
  const { panel, block, bar } = k,
    n = Math.max(1, Math.round((b - a) / 3)),
    w = (b - a) / n;
  const m = (b + a) / 2;
  block(m, h / 2, -0.13, b - a + 0.02, h, 0.21, dark);
  for (let i = 0; i < n; i++) {
    const u = a + w * (i + 0.5),
      v = (i + id) % 4;
    panel(plate('wall', v, v === 1 ? (site === 'wreck' ? 'ember' : 'pool') : 'dim'), u, 1.74, 0, w, 3.48);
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
      if (site === 'wreck') {
        for (let j = -2; j <= 2; j++) {
          const x = u + j * 0.29;
          const length = 0.56 + 0.21 * ((j + id + 5) % 4);
          if (!frozen(plan) && !wet(plan)) {
            bar([x, 0.36, 0.075], [x + 0.36, 0.36 + length, 0.075], 0.086, black);
          } else if (frozen(plan)) {
            k.g.tri(
              k.p(x - 0.16, 3.3, 0.06),
              k.p(x + 0.15, 3.3, 0.09),
              k.p(x - 0.05, 3.3 - length, 0.13),
              j % 2 ? tone : '#7b94ac',
            );
          } else {
            block(x, 0.7, 0.055, 0.29, 0.68, 0.045, '#364743');
            block(x, 1.06, 0.065, 0.29, 0.045, 0.06, '#80856c');
            block(x, 1.06 - length * 0.23, 0.11, 0.04, length * 0.46, 0.04, '#636a4e');
          }
        }
      } else if (variant === 1) {
        block(u, 1.81, 0.06, 1.68, 1.24, 0.09, iron);
        for (const s of pair) {
          block(u + s * 0.68, 1.81, 0.14, 0.13, 1.55, 0.08, steel);
          for (const t of pair) block(u + s * 0.68, 1.81 + t * 0.66, 0.19, 0.089, 0.089, 0.05, black);
        }
        bar([u - 0.42, 1.48, 0.17], [u + 0.39, 2.13, 0.17], 0.057, black);
      } else if (variant === 2) {
        for (let j = 0; j < 4; j++) {
          block(u, 1.37 + j * 0.29, 0.084, 1.53, 0.24, 0.13, black, 0.45);
          block(u, 1.47 + j * 0.29, 0.19, 1.37, 0.027, 0.045, tone);
        }
      }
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

// Faceted strata stay behind the collision face at foot and shoulder height and fold over the lip above it.
export function seam(k: Kit, a: number, b: number, h: number, id: number, variant: number, tunnel = false) {
  fault(k, a, b, h, id, tunnel, variant);
  const { g, p } = k;
  const r = seed(id),
    n = Math.ceil((b - a) / 1.52);
  const { faces: stony, vein, lip } = stone(variant);
  const profile = [
    [-0.02, 0],
    [0, 0.11],
    [-0.1, 0.24],
    [-0.29, 0.39],
    [0.27, 0.59],
    [0.72, 0.74],
    [1.67, 0.94],
    [2.87, 1],
  ] as const;
  let prev: Point[] = [];
  k.block((a + b) / 2, h / 2, -0.49, b - a, h, 0.08, '#1f1b22');
  for (let i = 0; i <= n; i++) {
    const q = profile.map(([d, y], j) => {
      const f = i === 0 || i === n;
      const u = a + (b - a) * (i / n) + (f ? 0 : (r() - 0.5) * 0.74);
      return p(
        u,
        h * y + (j === 0 || j === 7 ? 0 : h * 0.084 * (r() - 0.5)),
        f ? 0 : d + (r() - 0.5) * (j < 4 ? 0.28 : 1.06),
      );
    });
    if (i)
      for (let j = 1; j < q.length; j++) {
        const c = stony[j - 1]!,
          lode = j > 2 && j < 6 && r() < 0.17;
        g.tri(prev[j - 1]!, prev[j]!, q[j]!, lode ? vein : tint(c, 0.53 + r() * 0.71));
        g.tri(prev[j - 1]!, q[j - 1]!, q[j]!, lode ? lip : tint(c, 0.58 + r() * 0.51));
      }
    prev = q;
  }
}

// Hanging portal and the destination lettered on the face that can be read from the current chamber.
function portal(k: Kit, h: number, label: string, site: Site, id: number) {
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

// The north face shares a wall with the first corridor. A service trunk runs through
// its truss above the door, with paired intakes beside the time clock and tool board.
function gantry(k: Kit, w: number, h: number, plan: ExpeditionPlan) {
  const { site } = plan;
  const { g, p, block, bar, panel } = k;
  const width = w - 2.2,
    top = h - 0.54,
    bottom = gateHeight + 1.05;
  if (site !== 'cave') {
    const tone = weather(plan)[0];
    block(0, (top + bottom) / 2, 0.36, width, top - bottom, 0.18, black);
    for (let j = 0; j < 3; j++) {
      const level = bottom + (top - bottom) * (0.28 + 0.21 * j);
      block(0, level, 0.5, width, 0.17, 0.12, j === 1 ? copper : iron);
      block(0, level + 0.05, 0.57, width, 0.029, 0.03, j === 1 ? brass : steel);
    }
    for (const y of [bottom, top]) block(0, y, 0.7, width, 0.28, 0.52, black);
    for (let i = -4; i < 5; i++) {
      const u = (i * width) / 9,
        lean = i % 2 ? 0.68 : -0.68;
      block(u, bottom + 0.32, 0.56, 1.14, 0.19, 0.12, iron);
      block(u, bottom + 0.32, 0.63, 0.93, 0.08, 0.04, i % 3 === 1 ? copper : tone);
      bar([u - lean, bottom, 0.61], [u + lean, top, 0.61], 0.129, black);
      bar([u - lean, bottom, 0.82], [u + lean, top, 0.82], 0.045, steel);
    }
    if (site === 'wreck') {
      // A snapped sunshade hangs from the upper rail on the starboard side.
      // Anchor all four slats to the rail and leave the lower ends splayed open.
      for (let j = 0; j < 4; j++) {
        const x = 4.4 + j * 1.03;
        block(x, top, 0.92, 0.49, 0.32, 0.51, copper);
        bar([x, top, 0.98], [x - 4.4 - j * 0.23, top - 1.28 - j * 0.29, 1.53 + j * 0.37], 0.19, iron);
      }
    }
  } else {
    block(0, (top + bottom) / 2, 0.16, width, top - bottom, 0.28, '#12212d');
    for (let i = -12; i <= 12; i++) {
      const high = 1 + 1.84 * (0.5 + 0.5 * Math.sin(8.36 * i));
      bar([i * 0.84, top, 0.71], [i * 0.84 - 0.48, top - high, 0.64], 0.23, stone(plan.variant).vein);
      bar([i * 0.84 + 0.21, top, 0.91], [i * 0.84 - 0.37, top - 0.48 * high, 0.96], 0.097, stone(plan.variant).lip);
    }
  }
  for (const s of pair) {
    const x = s * (w * 0.27);
    if (site !== 'cave') {
      if (site === 'wreck') panel(dispatch(s < 0), x, 5.42, 0.56, w * 0.24, 3.02);
      else {
        const span = w * 0.24;
        block(x, 5.42, 0.38, span, 3.02, 0.22, black);
        for (let j = 0; j < 9; j++) {
          const y = 4.22 + 0.3 * j;
          block(x, y, 0.53, span, 0.14, 0.12, iron);
          block(x, y + 0.067, 0.6, span, 0.026, 0.08, steel);
        }
        for (const sign of pair) {
          const rail = x + sign * span * 0.45;
          block(rail, 5.42, 0.68, 0.34, 2.84, 0.13, dark);
          block(rail, 5.42, 0.75, 0.08, 2.48, 0.06, weather(plan)[0]);
        }
      }
      for (const y of [3.92, 6.92]) block(x, y, 0.78, w * 0.25, 0.32, 0.5, black);
      const bars = site === 'wreck' ? [-3.34, 3.34] : [-2.08, 0, 2.08];
      for (const dx of bars) block(x + dx, 5.42, 0.74, 0.13, 3.23, 0.38, black);
    }
    block(x, 1.64, 0.22, 4.76, 2.99, 0.17, black);
    if (s === 1) timeClock(k, site, x);
    else panel(toolShadows(), x, 1.39, 0.33, 4.53, 2.32);
    if (s !== 1) panel(enamel('TOOLS', ice), x, 2.9, 0.35, 2.55, 0.48);
    const u = s * (mouth + 1.38);
    block(u, 5.63, 0.82, 1.73, 4.26, 0.39, black);
    block(u, 5.54, 1.07, 1.48, 3.54, 0.11, hues[site]);
    for (let j = 0; j < 3; j++)
      for (const f of pair) {
        const y = 4.405 + j * 0.99,
          rise = plan.descending ? -0.255 : 0.255;
        bar([u + f * 0.58, y - rise, 1.19], [u, y + rise, 1.19], 0.129, bone);
      }
    const tone = site === 'wreck' ? amber : ice;
    bar([s * 3.9, 7.05, 0.91], [s * 10.94, 7.05, 0.91], 0.083, tone);
    wire(
      g,
      [p(s * 1.56, top, 0.88), p(s * 3.6, 9.32, 2.01), p(s * 6.51, 8.02, 3.99), p(s * 10.91, h, 5.84)],
      0.086,
      black,
    );
  }
}

// All layers of an observation bay use the same frame, extent and elevation. The exterior
// can overhang a slope, so do not project its footings down onto the next walking surface.
export function observation(g: G, r: Room, plan: ExpeditionPlan) {
  const frame = windowFrame(r, plan);
  if (!frame) return;
  const { side, half, x, z, floor } = frame;
  return { side, half, k: wallKit(g, x, z, side, floor) };
}

export function shell(g: G, r: Room, plan: ExpeditionPlan, bay: ReturnType<typeof observation>) {
  const { site } = plan;
  const well = wells(plan).find((w) => r.id === w.a || r.id === w.b);
  for (const [i, side] of sides.entries()) {
    const k = bulkhead(g, r, side),
      opened = r.opens.includes(side),
      width = i % 2 ? r.d : r.w;
    const field =
      site === 'cave'
        ? (a: number, b: number, j: number) => seam(k, a, b, r.h, j, plan.variant)
        : (a: number, b: number, j: number) => plating(k, a, b, r.h, plan, j);
    const key = 100 * r.id + 11 * i;
    if (opened) {
      field(-width / 2, -mouth, key);
      field(mouth, width / 2, key + 5);
      const hall = plan.halls.find(
        (h) =>
          (h.a === r.id || h.b === r.id) &&
          (side === 'N' ? h.z < r.z : side === 'S' ? h.z > r.z : side === 'W' ? h.x < r.x : h.x > r.x) &&
          h.alongX === (i % 2 === 1),
      );
      const to = hall && plan.rooms.find((b) => b.id === (hall.a === r.id ? hall.b : hall.a));
      if (hall?.service) serviceMouth(k, r.h, site);
      else portal(k, r.h, to?.name.toUpperCase() ?? 'PASSAGE', site, to?.id ?? r.id);
      if (to && tier(plan, to.z) !== tier(plan, r.z)) {
        const arrow = tier(plan, to.z) > tier(plan, r.z) ? 'UP ' : 'DOWN ';
        // On the face of the jamb, clear of the cave and of the clock and tool boards at arrival.
        const dir = tier(plan, to.z) > tier(plan, r.z) ? 1 : -1;
        for (const s of pair) {
          const u = s * (mouth + 0.39);
          k.block(u, 2.45, 0.66, 0.73, 1.2, 0.12, black);
          for (const y of [2.28, 2.67])
            for (const sign of pair)
              k.bar([u + sign * 0.255, y - dir * 0.12, 0.75], [u, y + dir * 0.12, 0.75], 0.059, amber);
        }
        k.block(0, gateHeight - 0.41, 0.28, 3.34, 0.82, 0.26, black);
        k.panel(enamel(arrow + tier(plan, to.z), amber), 0, gateHeight - 0.41, 0.43, 3.13, 0.74);
      }
    } else if (well && ((r.id === well.a && side === well.near) || (r.id === well.b && side === well.far))) {
      field(-width / 2, -mouth, key);
      field(mouth, width / 2, key + 5);
      inspection(k, plan, r, well);
    } else if (bay?.side === side) {
      const { half } = bay;
      field(-width / 2, -half, key);
      field(half, width / 2, key + 5);
      windowBay(bay.k, plan, r, half);
    } else field(-width / 2, width / 2, key);
    if (r.role === 'arrival' && side === 'N') gantry(k, width, r.h, plan);
  }
}

export function slabs(k: Kit, w: number, d: number, h: number, plan: ExpeditionPlan, id: number, corridor = false) {
  const { site } = plan;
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
      const t = site === 'wreck' ? 'ember' : 'pool';
      const variant = (i + 3 * j + id) % 4;
      const base =
        site === 'cave' && (!corridor || edge)
          ? shale(variant, plan.variant)
          : plate('deck', variant, lit ? t : edge ? 'edge' : 'dim');
      mat(base, x, 0, z, u, v);
    }
  block(0, h + 0.13, 0, w + 0.2, 0.26, d + 0.2, black);
  const p = Math.ceil(w / 4),
    q = Math.ceil(d / 4);
  for (let i = 0; i < p; i++)
    for (let j = 0; j < q; j++)
      mat(plate('roof', 0, 'edge'), w * ((i + 0.5) / p - 0.5), h - 0.019, d * ((j + 0.5) / q - 0.5), w / p, d / q);
}

export function crown(g: G, r: Room, site: Site, id: number) {
  const k = wallKit(g, r.x, r.z),
    { block, p, bar } = k;
  const random = seed(id),
    { h, d, w } = r;
  const broken = site === 'wreck';
  const hue = broken ? amber : ice;
  const n = Math.max(2, Math.floor(d / 5.4));
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) * d) / n - d / 2;
    if (site === 'cave') {
      for (let j = 0; j < 13; j++) {
        const x = ((j - 6) * w) / 14,
          dx = random() * 1.7;
        const v: Point = [x + dx, h - 1.41 - random() * 2.32, z + 1.47 * random()];
        const a: Point = [x - 2.61, h, z - 3.65],
          b: Point = [x + 2.28, h, z - 3.65],
          c: Point = [x + 2.9, h, z + 3.61];
        g.tri(p(...a), p(...b), p(...v), '#39323b');
        g.tri(p(...b), p(...c), p(...v), '#263238');
        g.tri(p(...a), p(...c), p(...v), '#191f25');
        if (j === 1 || j === 12) spike(g, ...p(x, h - 1.64, z), -1.25, 0.32, -0.28, 0.11, random);
      }
    } else {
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
  }
  for (const s of pair) {
    const x = w * 0.267 * s,
      v = d / 2 - 0.43,
      level = h - (site === 'cave' ? 2.87 : 1.21);
    bar([x, level, -v], [x, level, v], 0.21, broken ? copper : steelBlue, 6);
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
