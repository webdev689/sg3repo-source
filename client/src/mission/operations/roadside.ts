// Bend the Panther Valley Highway 07 fittings around the graded road. The deck and paint belong to
// the road mesh. Fixtures fit its sampled edges, including the outward sweep on an uneven turn.
import type { G, Point } from '../render/g.ts';
import type { RoadStyle } from './roadWear.ts';

type Height = (x: number, z: number) => number;
type Sample = { x: number; y: number; z: number; bridge: boolean };
type Station = {
  distance: number;
  yaw: number;
  bridge: boolean;
  at: (across: number, height: number, along?: number) => Point;
};

// Enamel, casings, castings and distribution-line colours from Panther Driving v6, crossing.ts.
const black = '#13191c',
  iron = '#323c3f',
  metal = '#4d595a',
  zinc = '#8d918b',
  oxide = '#995e3c',
  concrete = '#5f5d56',
  yellow = '#d69739',
  light = '#ffdc99',
  ember = '#f17f38';
const sides = [-1, 1] as const;

function profile(line: readonly Sample[]): Station[] {
  let distance = 0;
  return line.map((p, i) => {
    const a = line[i - 1] ?? p,
      b = line[i + 1] ?? p;
    distance += Math.hypot(p.x - a.x, p.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const x = Math.sin(yaw),
      z = Math.cos(yaw);
    return {
      distance,
      yaw,
      bridge: p.bridge,
      at: (u, h, v = 0) => [p.x + z * u + x * v, p.y + h, p.z - x * u + z * v],
    };
  });
}

/** Outside of a bend. A double-sided sign points to the inside of the turn from either approach. */
function chevron(g: G, p: Station, side: number, edge: number) {
  const x = side * (edge + 0.58);
  const face = (u: number, h: number, v = 0): Point => p.at(x + side * u, h, v);
  g.box(...face(0, 0.1), 0.14, 3.2, 0.14, iron, p.yaw);
  g.box(...face(0, 1.81), 0.94, 1.05, 0.18, black, p.yaw);
  for (const v of sides) {
    const tint = (u: number, h: number) => face(u, 1.81 + h, 0.102 * v);
    for (const j of sides) {
      g.quad(tint(-0.35, 0), tint(-0.05, 0), tint(0.35, 0.44 * j), tint(0.05, 0.44 * j), yellow);
    }
  }
}

/** Two opposed reflectors let a driver judge the width of the crossing even in haze. */
function marker(g: G, p: Station, x: number, bridge: boolean) {
  const top = bridge ? 1.48 : 1.08;
  const foot = bridge ? -0.42 : -1.5;
  g.box(...p.at(x, (top + foot) / 2), 0.32, top - foot, 0.32, bridge ? iron : concrete, p.yaw);
  for (const v of sides) {
    const lens = (u: number, h: number) => p.at(x + u, top - h, 0.171 * v);
    g.quad(lens(-0.13, 0.06), lens(0.13, 0.06), lens(0.13, 0.22), lens(-0.13, 0.22), x * v > 0 ? light : ember);
    if (bridge) g.quad(lens(-0.16, 0.48), lens(0, 0.48), lens(0.16, 0.27), lens(0, 0.27), yellow);
  }
}

// Conductor heads stand clear of both lanes. Keep each span straight in plan, with the original
// two different low catenaries. Crossed strips keep the thin cables visible from above and below.
function distribution(g: G, a: Station, b: Station, x: number) {
  for (const p of [a, b]) {
    g.box(...p.at(x, 0.1), 0.61, 3.2, 0.61, concrete, p.yaw);
    g.box(...p.at(x, 4.49), 0.24, 5.68, 0.24, iron, p.yaw);
    g.box(...p.at(x, 7.19), 0.96, 0.23, 0.29, metal, p.yaw);
    for (const side of sides) {
      const u = x + side * 0.33;
      g.box(...p.at(u, 7.65), 0.14, 0.71, 0.14, black, p.yaw);
      g.box(...p.at(u, 7.78), 0.25, 0.13, 0.25, zinc, p.yaw);
      const band = (h: number, s: number) => p.at(x + s, h, side * 0.32);
      g.quad(band(1.23, -0.27), band(1.23, 0.27), band(1.46, 0.27), band(1.46, -0.27), yellow);
    }
  }
  for (const side of sides) {
    const offset = x + side * 0.33;
    const drop = (b.distance - a.distance) * (0.047 + side * 0.006);
    const wire = (t: number, u: number, h: number): Point => {
      const y = 8.01 - 4 * drop * t * (1 - t) + h;
      const start = a.at(offset + u, y),
        end = b.at(offset + u, y);
      return [
        start[0] + t * (end[0] - start[0]),
        start[1] + t * (end[1] - start[1]),
        start[2] + t * (end[2] - start[2]),
      ];
    };
    for (let j = 0; j < 5; j++) {
      const t = j / 5,
        u = (j + 1) / 5;
      g.quad(wire(t, 0, 0.04), wire(t, 0, -0.04), wire(u, 0, -0.04), wire(u, 0, 0.04), black);
      g.quad(wire(t, 0.04, 0), wire(t, -0.04, 0), wire(u, -0.04, 0), wire(u, 0.04, 0), black);
    }
  }
}

// Twin shafts, wind bracing, crosshead and a high-visibility band just below the bearings.
function pier(g: G, p: Station, edge: number, ground: Height | undefined) {
  const leg = edge - 1.2;
  g.box(...p.at(0, -3.22), edge * 2, 1.06, 1.67, concrete, p.yaw);
  for (const side of sides) {
    const x = side * leg;
    // The bed of an island channel can be much deeper than the default pier.
    // Sink each footing under all four corners on its own side of the ravine.
    let foot = -32;
    if (ground) {
      foot = -5;
      for (const u of sides)
        for (const v of sides) {
          const [px, y, pz] = p.at(x + 0.75 * u, 0, 0.81 * v);
          foot = Math.min(foot, ground(px, pz) - y - 1.5);
        }
    }
    g.box(...p.at(x, (foot - 3.6) * 0.5), 1.28, -3.6 - foot, 1.42, concrete, p.yaw);
    g.box(...p.at(x, -3.97), 1.55, 0.45, 1.6, iron, p.yaw);
    // Separate the two braces in depth where they cross.
    const brace = (u: number, h: number) => p.at(u, h, 0.21 * side);
    g.quad(brace(x, -4.1), brace(x, -5), brace(-x, -13.9), brace(-x, -13), iron);
    const band = (h: number, v: number) => p.at(x + side * 0.65, h, v);
    g.quad(band(-4.1, -0.7), band(-4.1, 0.7), band(-4.8, 0.7), band(-4.8, -0.7), yellow);
  }
}

/** An abandoned service trail has only a cut survey post and a faded strip of enamel. */
function post(g: G, p: Station, x: number, lean: number) {
  const bent = Math.sin(lean);
  const tip = Math.cos(lean);
  const seat = (u: number, v: number, h: number): Point => p.at(x + u + h * bent, h * tip - u * bent, v);
  const a = seat(0, 0, -1),
    b = seat(0, 0, 0.91);
  g.rod(a, b, 0.104, '#523f35', 4);
  for (const side of sides) {
    const v = 0.11 * side;
    g.quad(seat(-0.066, v, 0.6), seat(-0.066, v, 0.8), seat(0.066, v, 0.76), seat(0.066, v, 0.57), yellow);
    g.quad(seat(-0.066, v, 0.52), seat(-0.066, v, 0.6), seat(0.066, v, 0.57), seat(0.066, v, 0.51), iron);
  }
}

/** Every deck panel follows its two road samples. The truss and piers have longer bays measured in metres. */
function span(
  g: G,
  path: Station[],
  start: number,
  end: number,
  edge: number,
  rand: () => number,
  ground: Height | undefined,
) {
  const viaduct = path[end]!.distance - path[start]!.distance > 160;
  let joint = path[start]!,
    bearing = joint,
    high = true;
  const scoured = rand() < 0.53 ? -1 : 1;
  let lastDrop = 0;
  pier(g, joint, edge, ground);
  for (const side of sides) marker(g, joint, side * (edge + 0.16), true);
  for (let i = start; i < end; i++) {
    const a = path[i]!,
      b = path[i + 1]!;
    const lip = edge + 0.35;
    g.quad(a.at(-lip, -0.7), a.at(lip, -0.7), b.at(lip, -0.7), b.at(-lip, -0.7), iron);
    for (const side of sides) {
      const x = side * lip;
      g.quad(a.at(x, -0.7), a.at(side * edge, 0.06), b.at(side * edge, 0.06), b.at(x, -0.7), concrete);
    }
    const last = i + 1 === end;
    // Tighten the bays on corners so the guardrail never takes a shortcut across the lane.
    const length = b.distance - joint.distance;
    const next = path[i + 2] ?? b;
    const turn = Math.abs(Math.sin(next.yaw - joint.yaw));
    if (!last && length < (viaduct ? 13 : 8) && turn * (next.distance - joint.distance) < 1) continue;
    const support = b.distance - bearing.distance >= 30 && path[end]!.distance - b.distance >= 12;
    for (const side of sides) {
      const x = (edge - 0.36) * side;
      const from = high ? -0.48 : -2.9,
        to = high ? -2.9 : -0.48;
      g.quad(joint.at(x, from), joint.at(x, from + 0.4), b.at(x, to + 0.4), b.at(x, to), metal);
      const chord = x + 0.092 * side;
      g.quad(
        joint.at(chord, -2.49),
        joint.at(x - side * 0.08, -2.49),
        b.at(x - side * 0.08, -2.49),
        b.at(chord, -2.49),
        iron,
      );
      g.quad(joint.at(chord, -2.92), joint.at(chord, -2.49), b.at(chord, -2.49), b.at(chord, -2.92), oxide);
      const rail = side * (edge + 0.16);
      const scarred = side === scoured && rand() < 0.43;
      const tint = scarred ? '#796d5c' : zinc;
      // Carry the actual bent endpoint into the next bay. Re-seat the last
      // panel at the abutment so the rail meets its end post at both ends.
      const up = side === scoured ? lastDrop : 0;
      const down = scarred && !last ? rand() * 0.37 : 0;
      if (side === scoured) lastDrop = down;
      g.quad(
        joint.at(rail, 0.57 - up),
        joint.at(rail, 0.9 - up),
        b.at(rail, 0.9 - down),
        b.at(rail, 0.57 - down),
        tint,
      );
      if (scarred) {
        const u = rail - side * 0.012;
        g.tri(joint.at(u, 0.88 - up), joint.at(u, 0.64 - up), b.at(u, 0.7 - down), oxide);
      }
      if (last || support) {
        // Lay hazard stripes on the chord of the bent guardrail. Using the
        // station tangent sent the last stripe into thin air on tight curves.
        const stripe = (h: number, along: number): Point => {
          const t = Math.max(0, Math.min(1, -along / length));
          const u = rail - side * 0.03,
            src = joint.at(u, h - up),
            dst = b.at(u, h - down);
          return [dst[0] + t * (src[0] - dst[0]), dst[1] + t * (src[1] - dst[1]), dst[2] + t * (src[2] - dst[2])];
        };
        for (let n = 0; n < 4; n++) {
          const j = -0.2 - n * 0.45;
          g.quad(
            stripe(0.59, j - 0.16),
            stripe(0.88, j + 0.05),
            stripe(0.88, j + 0.22),
            stripe(0.59, j + 0.01),
            n % 2 ? zinc : black,
          );
        }
      }
      // The short pinned frame at a pier echoes the Highway 07 silhouette above the deck.
      if ((support || (last && bearing === path[start])) && length > 5) {
        const pin = rail + side * 0.08;
        const a = joint.at(pin, 0.84),
          end = b.at(pin, 0.84);
        const apex = (h: number, t = 0.5): Point => [
          a[0] + t * (end[0] - a[0]),
          (a[1] + end[1]) / 2 + h,
          a[2] + t * (end[2] - a[2]),
        ];
        g.quad(a, apex(2.06), apex(2.42), joint.at(pin, 1.2), iron);
        g.quad(end, apex(2.06), apex(2.42), b.at(pin, 1.2), metal);
        const baseA = joint.at(rail, 0.71 - up),
          baseB = b.at(rail, 0.71 - down);
        const foot = (s: number): Point => [
          baseA[0] + (baseB[0] - baseA[0]) * s,
          baseA[1] + (baseB[1] - baseA[1]) * s,
          baseA[2] + (baseB[2] - baseA[2]) * s,
        ];
        g.quad(foot(0.49), apex(2.021, 0.49), apex(2.021, 0.51), foot(0.51), metal);
      }
      if (last || (support && (!viaduct || side === (high ? 1 : -1)))) marker(g, b, rail, true);
      else g.quad(b.at(rail, -0.39, -0.14), b.at(rail, -0.39, 0.14), b.at(rail, 1, 0.14), b.at(rail, 1, -0.14), iron);
    }
    if (support || (last && b.distance - bearing.distance >= 4)) {
      pier(g, b, edge, ground);
      bearing = b;
    }
    joint = b;
    high = !high;
  }
}

/** Highway 07 fittings for a graded Operations road. Call once per line inside its terrain cache. */
export function roadside(
  g: G,
  line: readonly Sample[],
  seed: number,
  minor: boolean,
  style: RoadStyle = minor ? 'Gravel' : 'Freight',
  ground?: Height,
  edge = minor ? 3.5 : 5,
  excluded?: Uint8Array,
): void {
  if (line.length < 2) return;
  const path = profile(line);
  let state = (seed ^ 0x3ed50acb) >>> 0;
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const mud = style === 'Twin track',
    aggregate = style === 'Gravel',
    broken = style === 'Broken asphalt';
  const loose = mud || aggregate;
  const electrified = !mud && (!aggregate || rand() < 0.22) && (!broken || rand() < 0.53);
  const flank = rand() > 0.5 ? 1 : -1;
  const stop = path.at(-1)!.distance - 35;
  let next = 35 + rand() * 11,
    nextPair = 41 + rand() * (minor ? 170 : 70),
    nextBend = 35,
    secondPole = -1;
  for (let i = 0; i < path.length - 1; i++) {
    const p = path[i]!;
    if (p.bridge || path[i + 1]!.bridge) {
      let end = i + 1;
      while (end + 1 < path.length && (path[end]!.bridge || path[end + 1]!.bridge)) end++;
      span(g, path, i, end, 5, rand, ground);
      next = path[end]!.distance + 10;
      nextBend = next;
      i = end - 1;
      continue;
    }
    if (p.distance < 35 || p.distance > stop || i === secondPole || excluded?.[i]) continue;
    const prev = path[i - 2] ?? p,
      ahead = path[i + 2] ?? p;
    const bend = Math.sin(ahead.yaw - prev.yaw);
    if (!loose && Math.abs(bend) > 0.23 && p.distance >= nextBend) {
      const side = -Math.sign(bend);
      chevron(g, p, side, edge);
      // A folded strip on the outside verge. Avoid poles and the first marker of a bridge.
      for (let j = i; j < i + 4 && j + 1 < path.length; j++) {
        const a = path[j]!,
          b = path[j + 1]!;
        if (b.distance > stop || j + 1 === secondPole || b.bridge || path[j + 2]?.bridge || excluded?.[j + 1]) break;
        const x = side * (edge + 0.34);
        g.quad(a.at(x, 0.54), a.at(x, 0.83), b.at(x, 0.83), b.at(x, 0.54), zinc);
        g.quad(a.at(x, 0.83), a.at(x + side * 0.24, 0.87), b.at(x + side * 0.24, 0.87), b.at(x, 0.83), iron);
        g.quad(b.at(x, -1.5, -0.12), b.at(x, -1.5, 0.12), b.at(x, 0.83, 0.12), b.at(x, 0.83, -0.12), metal);
      }
      nextBend = p.distance + 18;
      next = p.distance + 10;
    } else if (electrified && p.distance >= nextPair && p.distance >= nextBend) {
      let j = i + 1;
      while (j < path.length && !path[j]!.bridge && !excluded?.[j] && path[j]!.distance - p.distance < 27) j++;
      const far = path[j];
      if (far && !far.bridge && far.distance <= stop && !path[j + 1]?.bridge && !excluded?.[j]) {
        distribution(g, p, far, flank * (edge + 0.57));
        secondPole = j;
        nextPair = far.distance + 98 + rand() * 80;
        next = p.distance + 9;
      } else nextPair = p.distance + 30;
    } else if (p.distance >= next) {
      const sign = rand() > 0.5 ? 1 : -1;
      if (loose || (broken && rand() < 0.34)) post(g, p, sign * (edge + 0.22 + rand() * 0.51), (rand() - 0.5) * 0.66);
      else marker(g, p, sign * (edge + 0.51), false);
      next = p.distance + (mud ? 82 : aggregate ? 56 : broken ? 39 : 22) + rand() * (loose ? 48 : 15);
    }
  }
}
