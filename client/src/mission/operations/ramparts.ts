// All geometry and hit volumes live in the same colony coordinates. SiteKit
// handles both reflection and the heading of the road on the way out.
import type { Colour, Point } from '../render/g.ts';
import { sides, type Colony } from './colony.ts';
import type { City, Gate } from './cityPlan.ts';
import type { XZ } from './land.ts';
import { hash, type Level } from './facades.ts';
import { castConcrete, bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow } from './siteKit.ts';

export interface WallPart {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Spin in SiteKit. The along-wall basis in local XZ is [cos(yaw),sin(yaw)]. */
  yaw: number;
  fixed?: true;
}

const bayLength = 9.5,
  towerWidth = 8,
  bevel = 18;

/** Every wall of a city: the outer one, then the one round its keep. */
export const rings = (city: Pick<City, 'gates' | 'half' | 'keep'>) =>
  [city, ...(city.keep ? [city.keep] : [])].map(wallParts);

/** Clockwise from the south gate: each gate, then the bays and towers up to the next. */
export function wallParts({ gates, half }: Pick<City, 'gates' | 'half'>): WallPart[] {
  const parts: WallPart[] = [];
  const put = (id: string, x: number, z: number, yaw: number, w: number, tower: boolean) => {
    const h = tower ? 14.6 : 9;
    parts.push({
      id: 'wall-' + id,
      x,
      z,
      y: h / 2,
      w,
      d: tower ? 6 : 3,
      h,
      yaw,
      ...(tower && { fixed: true as const }),
    });
  };
  // Fill a straight run with bays, a tower standing between every five or six.
  function run(name: string, a: XZ, b: XZ, yaw: number, corner = false) {
    const length = Math.hypot(b.x - a.x, b.z - a.z),
      towers = corner ? 1 : Math.max(0, Math.round(length / 62) - 1);
    const bays = Math.max(towers + 1, Math.round((length - towers * towerWidth) / bayLength)),
      w = (length - towers * towerWidth) / bays;
    let at = 0,
      done = 0;
    for (let i = 0; i < bays + towers; i++) {
      const tower = done < towers && i - done >= Math.round((bays * (done + 1)) / (towers + 1));
      const span = tower ? towerWidth : w,
        t = (at + span / 2) / length;
      put(name + '-' + i, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, yaw, span, tower);
      at += span;
      if (tower) done++;
    }
  }
  gates.forEach((gate, i) => {
    const next = gates[(i + 1) % 4]!;
    const along = (g: Gate, u: number): XZ => ({ x: g.x + u * Math.cos(g.yaw), z: g.z + u * Math.sin(g.yaw) });
    const jamb = (side: string, u: number) => {
      const { x, z } = along(gate, u);
      parts.push({
        id: `wall-gate-${gate.name}-${side}`,
        fixed: true,
        x,
        y: 7.9,
        z,
        w: 7,
        h: 15.8,
        d: 7.6,
        yaw: gate.yaw,
      });
    };
    jamb('left', -9.5);
    parts.push({
      id: `wall-gate-${gate.name}-bridge`,
      fixed: true,
      x: gate.x,
      y: 10.5,
      z: gate.z,
      w: 12,
      h: 4.6,
      d: 6.1,
      yaw: gate.yaw,
    });
    jamb('right', 9.5);
    // The corner between this side and the next, cut back by the bevel on both.
    const corner = {
      x: i < 2 ? half.x : -half.x,
      z: i === 1 || i === 2 ? -half.z : half.z,
    };
    const from = { x: corner.x - bevel * Math.cos(gate.yaw), z: corner.z - bevel * Math.sin(gate.yaw) },
      to = { x: corner.x + bevel * Math.cos(next.yaw), z: corner.z + bevel * Math.sin(next.yaw) };
    run(gate.name + '-a', along(gate, 13), from, gate.yaw);
    run(gate.name + '-b', from, to, Math.atan2(to.z - from.z, to.x - from.x), true);
    run(gate.name + '-c', to, along(next, -13), next.yaw);
  });
  return parts;
}

function bay(c: Colony, p: WallPart) {
  const cos = Math.cos(p.yaw),
    sin = Math.sin(p.yaw);
  const at = (u: number, y: number, v: number): Point => [p.x + u * cos - v * sin, y, p.z + u * sin + v * cos];
  const block = (
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
    colour: Colour,
    pitch = 0,
    roll = 0,
  ) => c.box(...at(u, y, v), w, h, d, colour, p.yaw, pitch, roll);
  const face = (u: number, y: number, v: number, w: number, h: number, colour: Colour, lean = 0) =>
    c.quad(
      at(u - w / 2, y - h / 2, v),
      at(u + w / 2, y - h / 2, v),
      at(u + w / 2 + lean, y + h / 2, v),
      at(u - w / 2 + lean, y + h / 2, v),
      colour,
    );
  return { at, block, face };
}

// A dry joint at the end of each precast bay. The ends of both leaves are
// mitred to the same bisector. A missing bay exposes its neighbours' caps.
function panel(c: Colony, chain: readonly WallPart[], i: number, health: (i: number) => number, level: Level) {
  const p = chain[i]!,
    hp = health(i),
    tint = hash(c.seed, 90, i);
  const { at, block, face } = bay(c, p);
  const { paint, accent, wallTint } = c;
  const w = p.w,
    half = w / 2;
  const left = Math.tan(((chain[i - 1]?.yaw ?? p.yaw) - p.yaw) / 2);
  const right = Math.tan((p.yaw - (chain[i + 1]?.yaw ?? p.yaw)) / 2);
  const edge = (s: number, y: number, v: number) => at(s * (half + (s < 0 ? left : right) * v), y, v);
  const concrete = castConcrete(tint < 0.22 ? 0x797a70 : tint < 0.51 ? 0x67685e : 0x85867d);
  // Cross-section from the foot of the exterior battered skirt to the
  // inner service walkway. Only close a cut face when its neighbour
  // is missing. Intact panels meet without a duplicate internal face.
  function course(y: number, h: number, back: number, front: number, rear: number, outer: number, col: Colour) {
    for (const s of sides) {
      if (health(i + s) > 0) continue;
      c.quad(edge(s, y, back), edge(s, y, front), edge(s, h, outer), edge(s, h, rear), steel);
    }
    c.quad(edge(-1, y, back), edge(1, y, back), edge(1, h, rear), edge(-1, h, rear), col);
    c.quad(edge(1, y, front), edge(-1, y, front), edge(-1, h, outer), edge(1, h, outer), col);
  }
  course(-0.66, 1.4, -1.53, 1.94, -1.42, 1.46, steel);
  course(1.4, 6.29, -1.42, 1.46, -1.42, 1.46, concrete);
  course(6.29, 6.68, -1.42, 1.46, -1.42, 1.46, paint);
  course(6.68, 7.56, -1.42, 1.46, -1.42, 1.46, frame);
  course(7.56, 8.03, -1.42, 1.46, -2.01, 1.77, trim);
  c.quad(edge(-1, 8.03, -2.01), edge(1, 8.03, -2.01), edge(1, 8.03, 1.77), edge(-1, 8.03, 1.77), steel);
  if (level === 2) return;
  if (level === 1) {
    // From a street or two away a bay is its rib, its parapet and the stripe that numbers it.
    block(half - 0.5, 3.84, 1.6, 0.9, 7.81, 1, frame);
    block(0, 8.4, 1.36, w * 0.8, 0.8, 0.57, wallTint);
    face(0, 7.11, 1.8, w - 0.96, 0.16, hp < 2 ? rust : accent);
    face(0, 5.84, 1.6, 2.76, 0.4, hp < 3 ? rust : lamp);
    face(0, 3.01, -1.46, w * 0.58, 1.79, paint);
    if (hp < 4) face(0, 3.3, 1.55, 2.4 * (4 - hp), 2 * (4 - hp), coal);
    return;
  }
  c.quad(edge(-1, -0.66, -1.53), edge(1, -0.66, -1.53), edge(1, -0.66, 1.94), edge(-1, -0.66, 1.94), frame);
  // Precast ribs, drain slots and a stepped observation parapet.
  for (const s of sides) {
    const u = s * (half - 0.75);
    block(u, 3.84, 1.48, 0.68, 7.81, 0.85, frame);
    block(u, 2.01, 1.96, 0.75, 4.31, 0.68, steel, 0.17);
    block(u, 5.89, 1.93, 0.54, 1.58, 0.14, hp < 2 ? rust : paint);
    face(u, 6.39, 2.021, 0.48, 0.15, bone);
    block(u - s * 0.23, 3.76, -1.46, 0.39, 7.57, 0.52, steel);
    block(s * w * 0.28, 8.51, 1.36, w * 0.405, 1.03, 0.57, wallTint);
    face(s * w * 0.28, 8.47, 1.675, w * 0.405 - 0.16, 0.28, paint);
    face(s * (half - 1.78), 2.18, 1.487, 1.06, 0.21, frame);
    // An inside handrail with the occasional folding ladder down to the street.
    block(s * (half - 1.02), 8.51, -1.76, 0.12, 1.01, 0.12, frame);
  }
  // Shorten the inside railing at a bend by the same miter as the deck.
  block((left - right) * 0.88, 8.995, -1.76, w - 0.16 - (left + right) * 1.76, 0.11, 0.13, trim);
  block(0, 8.24, 1.35, w - 0.2, 0.42, 0.48, steel);
  block(0, 7.08, 1.57, w - 0.86, 0.3, 0.33, coal);
  face(0, 7.11, 1.766, w - 0.96, 0.12, hp < 2 ? rust : accent);
  face(0, 7.12, -1.45, w - 1, 0.17, accent);
  // A recessed signal rail and matching sector markings face the approach.
  block(0, 5.84, 1.57, 2.76, 0.59, 0.43, coal);
  for (let j = -1; j <= 1; j++) face(j * 0.77, 5.86, 1.805, 0.61, 0.23, hp < 3 ? rust : tint > 0.84 ? signal : lamp);
  for (let j = -1; j < 2; j++) face(j * 0.63 - 0.27, 5.03, 1.488, 0.43, 0.42, bone, 0.3);
  face(0, 3.01, -1.447, w * 0.58, 1.79, paint);
  for (let j = 0; j < 3; j++) face(-0.66 + j * 0.61, 3.08, -1.473, 0.28, 0.65, bone, 0.25);
  if (i % 4 === 2) {
    for (const s of sides) block(s * 0.54, 4.25, -1.98, 0.11, 8.55, 0.16, steel);
    for (let j = 0; j < 18; j++) {
      const y = 0.42 + j * 0.46;
      face(0, y, -2.09, 1.2, 0.084, trim);
      c.quad(
        at(-0.6, y + 0.042, -2.09),
        at(0.6, y + 0.042, -2.09),
        at(0.6, y + 0.042, -1.97),
        at(-0.6, y + 0.042, -1.97),
        steel,
      );
    }
  }
  if (hp < 4) {
    // Expose two faces of the same spall and extend the fractures per hit.
    const r = 4 - hp;
    for (const s of sides) {
      const mark = (a: number, scale: number, depth: number): Point => {
        const reach = (0.83 + 0.16 * Math.sin(i * 13 + a * 5) + 0.13 * Math.cos(a * 3)) * scale;
        return at(Math.cos(a) * reach, 3.33 + Math.sin(a) * reach * 0.86, s * (depth + (s > 0 ? 1.46 : 1.42)));
      };
      for (let j = 0; j < 11; j++) {
        const a = (j * 2 * Math.PI) / 11,
          b = ((j + 1) * 2 * Math.PI) / 11;
        const inner = 0.63 * r;
        const from = mark(a, inner, 0.16),
          to = mark(b, inner, 0.16);
        c.tri(mark(0, 0, 0.11), from, to, j % 4 === 1 ? 0x32282a : coal);
        c.quad(from, to, mark(b, inner + 0.38, 0.08), mark(a, inner + 0.38, 0.08), j % 3 ? frame : rust);
        if (j % 3 === 1) {
          c.tri(from, to, mark(a + 0.29, inner + 0.92, 0.085), coal);
        }
      }
    }
    if (hp < 3)
      for (let j = -1; j <= 1; j++) {
        c.bar(at(j * 0.57 - 0.46, 2.63, 1.66), at(j * 0.57 + 0.39, 3.66, 1.85 + j * 0.07), 0.057, rust, 4);
      }
  }
}

function tower(c: Colony, p: WallPart, i: number, level: Level) {
  const { block, at, face } = bay(c, p);
  const { paint, accent } = c;
  const gate = p.id.startsWith('wall-gate');
  const h = p.h,
    width = p.w,
    depth = p.d;
  const v = depth / 2;
  block(0, 4.61, 0, width, 10.31, depth, steel);
  block(0, 1.37, 0.41, width - 0.42, 3.14, depth + 1, frame);
  block(0, 5.68, v, width * 0.65, 5.21, 0.62, paint);
  block(0, 6.25, v + 0.34, width * 0.51, 3.08, 0.16, coal);
  // The control room is glazed on all four sides with a projecting sunshade.
  const span = gate ? width + 0.46 : width + 0.86;
  block(0, 9.82, 0, width - 0.2, 1.17, depth + 0.33, frame);
  block(0, 10.33, 0, span, 0.72, depth + 1.52, paint);
  block(0, h * 0.5 + 5.08, 0, width - 0.44, h - 10.29, depth - 0.17, frame);
  block(0, h - 2.22, 0, width - 0.29, 1.67, depth + 0.37, 0x20363a);
  block(0, h - 1.25, 0.03, span - 0.09, 0.39, depth + 1.13, accent);
  block(0, h - 0.57, 0.02, span, 1.04, depth + 0.97, steel);
  block(0, h - 0.05, 0, span + 0.05, 0.23, depth + 0.45, frame);
  if (level) {
    for (const s of sides) if (level === 1) block(s * (width / 2 - 0.53), 4.42, v + 0.3, 0.72, 9.36, 1, coal);
    c.bar(at(1.42, h, 0), at(1.42, h + (gate ? 5.51 : 3.62), 0), 0.11, frame, 3);
    return;
  }
  for (const s of sides) {
    const x = s * (width / 2 - 0.53);
    block(x, 4.42, v + 0.25, 0.72, 9.36, 0.91, coal);
    block(x, 4.08, v + 0.71, 0.56, 8.92, 0.21, paint);
    block(x, 1.21, v + 0.87, 0.62, 2.6, 0.41, trim);
    block(x, 2.63, v + 0.91, 0.61, 0.41, 0.34, accent);
    block(x, 9.57, v + 0.37, 0.76, 0.48, 1.16, frame);
    face(x, 9.55, v + 0.982, 0.54, 0.21, gate ? signal : lamp);
    for (const j of [-2, -1, 0, 1, 2]) {
      const u = (j * (width - 1.01)) / 5;
      face(
        u,
        h - 2.21,
        s * (v + 0.215),
        (width - 1.73) / 5,
        1.26,
        (i + j + (s < 0 ? 1 : 0)) % 5 === 0 ? 0xdeae65 : 0x4c6260,
      );
      face(u, h - 2.63, s * (v + 0.246), (width - 1.75) / 5, 0.31, 0x27363a);
    }
    block(s * (width / 2 - 0.094), h - 2.21, 0, 0.29, 1.65, 0.31, steel);
    block(x, h - 2.19, v + 0.29, 0.24, 1.94, 0.35, frame);
    // Floodlight brackets are pitched towards the foot of the tower.
    block(x, h - 0.18, v + 0.73, 1.22, 0.72, 0.69, coal, 0.38);
    block(x, h - 0.34, v + 1.06, 1.02, 0.46, 0.094, lamp, 0.38);
    block(x, h + 0.46, 0.31, 0.49, 1.09, 0.55, steel);
  }
  const mast = i % 2 ? 1.42 : -1.42,
    tip = h + (gate ? 5.51 : 3.62);
  block(0, h + 0.44, -0.33, 3.74, 0.99, 2.3, paint);
  c.bar(at(mast, h + 0.89, 0), at(mast, tip, 0), 0.11, frame, 5);
  block(mast, tip - 1.38, 0, 1.84, 0.19, 0.31, steel);
  block(mast, tip, 0, 0.28, 0.35, 0.27, orange);
  if (gate) {
    // Painted inverted chevrons on the armoured shutters by the road.
    for (let k = 0; k < 3; k++)
      for (const s of sides) {
        const y = 5.16 + k * 0.88,
          z = v + 0.46;
        c.quad(
          at(0, y + 0.53, z),
          at(s * 1.36, y, z),
          at(s * 1.36, y + 0.39, z),
          at(0, y + 0.92, z),
          k === 2 ? bone : accent,
        );
      }
  } else
    for (let j = -2; j <= 2; j++) {
      block(0, 6.24 + j * 0.52, v + 0.46, width * 0.48, 0.18, 0.25, trim, 0.16);
    }
}

function gatehouse(c: Colony, p: WallPart) {
  const { block, face } = bay(c, p);
  const { accent, paint } = c;
  block(0, 10.55, 0, 12, 4.39, 6.1, frame);
  block(0, 8.69, 0, 12.06, 0.46, 6.53, steel);
  block(0, 12.71, 0, 12.17, 0.52, 6.94, paint);
  for (const s of sides) {
    block(0, 11.27, s * 3.12, 11.96, 1.84, 0.42, coal);
    for (let j = -3; j <= 3; j++) {
      face(j * 1.65, 11.35, s * 3.36, 1.51, 1.27, j === -2 ? 0xd7994d : 0x465c5c);
      face(j * 1.65, 10.98, s * 3.384, 1.51, 0.39, 0x243637);
    }
    block(0, 10.17, s * 3.23, 11.99, 0.26, 0.52, accent);
    block(0, 9.43, s * 3.18, 10.87, 0.93, 0.55, coal);
    for (let j = -9; j <= 9; j++) face(j * 0.54 - 0.18, 9.44, s * 3.483, 0.26, 0.48, yellow, 0.36);
    block(s * 3.93, 8.39, 0.03, 1.34, 0.23, 3.27, coal);
    block(s * 3.93, 8.249, 0.03, 1.12, 0.098, 3.03, lamp);
    block(s * 4.96, 13.51, 0, 0.34, 1.14, 0.39, frame);
  }
  block(0, 13.83, 0, 9.72, 0.16, 0.22, trim);
  block(0, 13.39, 0, 9.72, 0.12, 0.22, trim);
  // Unit crest, screen-aligned in the frontage, right through both reflections.
  block(0, 11.54, 3.59, 2.15, 2.15, 0.39, frame, 0, Math.PI / 4);
  block(0, 11.54, 3.84, 1.76, 1.76, 0.18, accent, 0, Math.PI / 4);
  for (const s of sides) block(s * 0.43, 11.56, 3.992, 0.33, 1.48, 0.19, bone, 0, s * 0.58);
}

/** Draw parts `from` to `to` of a wall. Each bay owns its rails, lights and markings, so a breach leaves no trim. */
export function ramparts(
  c: Colony,
  chain: readonly WallPart[],
  hp: (id: string) => number = () => 4,
  from = 0,
  to = chain.length,
  level: Level = 0,
): void {
  const health = (i: number) => {
    const p = chain[i];
    return !p || p.fixed ? 4 : hp(p.id);
  };
  for (let i = from; i < to; i++) {
    const p = chain[i]!;
    if (p.id.endsWith('-bridge')) gatehouse(c, p);
    else if (p.fixed) tower(c, p, i, level);
    else if (health(i) > 0) panel(c, chain, i, health, level);
  }
}
