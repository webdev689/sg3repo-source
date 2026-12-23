// The lower landing shares the surface mine's hoist centre and direction. Distances
// along the haulage drift are measured forward from the open side of the lift.
import { cos, sin, sm, tau, vein, withFieldSeed } from '../field/kit.ts';
import { crystal } from '../field/terrain.ts';
import type { Camera, Colour, G, Point } from '../render/g.ts';
import { random } from './land.ts';
import type { Region } from './regions.ts';
import { tone } from './ecology.ts';
import { bone, coal, frame, lamp, orange, rust, signal, siteKit, steel, trim, yellow } from './siteKit.ts';

const sides = [-1, 1] as const;
const bulkhead = 144;
const coalNumber = 0x13171c;
const stops = [8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112];
function alignment(op: Region) {
  const anchor = op.landmarks.find((p) => p.kind === 'mine');
  if (!anchor) throw new Error('The region has no mine headframe');
  const lift = anchor;
  const seed = (op.seed ^ (lift.seed * 79) ^ 0xc2955) >>> 0;
  const roll = random(seed),
    a = lift.angle,
    c = cos(a),
    s = sin(a);
  const turn = roll() > 0.5 ? 1 : -1,
    swing = 4.3 + roll() * 3.8,
    offset = roll() * tau;
  const sink = 10 + roll() * 7,
    bend = roll() * 7 - 3.5;
  const x = (d: number) =>
    sm((d - 5) / 19) * sm((117 - d) / 20) * turn * (swing * sin((d - 14) / 13 + offset) + bend * sin(d / 6.8));
  const y = (d: number) => lift.y - 105 - sink * sm((d - 10) / 105);
  const reach = (d: number) => sm((d - 95) / 24);
  const bay = (d: number) => sm((d - 27) / 10) * sm((58 - d) / 12);
  const width = (d: number) => 5.18 + 2.65 * bay(d) + 8.7 * reach(d) + 0.42 * sin(d * 0.32 + offset);
  const height = (d: number) => 6.72 + 1.5 * bay(d) + 10.5 * reach(d) + 0.68 * sin(d * 0.17 + offset);
  function point(d: number, across = 0, up = 0): Point {
    const u = x(d) + across,
      w = d - 11;
    return [lift.x + c * u - s * w, y(d) + up, lift.z + s * u + c * w];
  }
  function distance(cam: Camera) {
    return 11 - (cam.x - lift.x) * s + (cam.z - lift.z) * c;
  }
  const revision = [seed, op.province.id, lift.x, lift.y, lift.z, a].join('-');
  function tangent(d: number) {
    const here = point(d - 1),
      next = point(d + 1);
    return Math.atan2(here[0] - next[0], next[2] - here[2]);
  }
  return { seed, point, distance, width, height, reach, tangent, angle: a, revision };
}
type Gallery = ReturnType<typeof alignment>;

export function galleryCamera(op: Region, u: number): Camera {
  const { point, reach } = alignment(op);
  const d = Math.min(1, Math.max(0, u)) * 119,
    reveal = reach(d);
  const [x, y, z] = point(d, 0.31 * sin(d * 0.11) - 1.85 * reveal, 1.86 + 0.35 * reveal);
  const [tx, ty, tz] = point(d + 8.5, 0, 1.55 + 3.24 * reveal);
  return { x, y, z, yaw: Math.atan2(tx - x, z - tz), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)), fov: 1.09 };
}

// Cross sections share all vertices between the two end caps. The uneven strata
// widen over the loading siding and break open into a high seam at the far end.
function bedrock(g: G, op: Region, path: Gallery) {
  const { point, width, height, reach, seed } = path,
    roll = random(seed + 23);
  const profile = [
    [-0.81, 0],
    [-0.99, 0.14],
    [-1, 0.39],
    [-0.92, 0.57],
    [-0.96, 0.69],
    [-0.71, 0.86],
    [-0.43, 0.96],
    [-0.12, 1],
    [0.25, 0.97],
    [0.52, 0.92],
    [0.76, 0.87],
    [0.94, 0.71],
    [0.89, 0.54],
    [1, 0.34],
    [0.96, 0.14],
    [0.81, 0],
    [0.33, 0],
    [0, 0],
    [-0.33, 0],
  ] as const;
  const stone = tone(op.province.land[3], 0x4c4549, 0.62);
  const ore = tone(op.province.land[4], 0x85bfc2, 0.46);
  let previous: Point[] = [];
  for (let d = -6; d <= bulkhead; d += 2) {
    const ring = profile.map(([u, v]) => {
      const wall = v !== 0;
      const jitter = wall ? 0.085 * (roll() - 0.5) : 0;
      return point(d, width(d) * (u + jitter), height(d) * (v + jitter));
    });
    if (d === -6 || d === bulkhead)
      for (let j = 0; j < ring.length; j++)
        g.tri(
          ring[j]!,
          ring[(j + 1) % ring.length]!,
          point(d, 0, height(d) * 0.49),
          tone(stone, coalNumber, 0.35 * roll()),
        );
    if (previous.length) {
      const glow = 1 - Math.abs(((d + 12) % 8) - 4) * 0.21;
      const contaminated = reach(d);
      for (let j = 0; j < ring.length; j++) {
        const k = (j + 1) % ring.length;
        const wall = j < 15;
        const lode = (j === 2 || j === 11) && sin(0.145 * d + j + (seed % 11)) > 0.09;
        const tint = tone(
          wall ? stone : 0x544d47,
          contaminated > 0.4 ? 0x94293b : d < 56 ? 0xb6814d : 0x517879,
          0.24 * (0.5 + glow) + 0.21 * contaminated,
        );
        const base = tone(tint, ore, lode ? 0.48 : 0.04, 0.46 + roll() * 0.45 + (j >= 5 && j <= 9 ? 0 : 0.22));
        g.tri(previous[j]!, previous[k]!, ring[k]!, base);
        g.tri(ring[k]!, ring[j]!, previous[j]!, tone(base, stone, 0.14, 0.82 + 0.44 * roll()));
      }
      // Two shallow gutters have a broken line of reflections beneath the lights.
      for (const side of sides) {
        const a = side * 1.76,
          b = a + side * (0.43 + roll() * 0.64);
        if (roll() < 0.83) {
          g.quad(
            point(d - 2, a, 0.021),
            point(d - 2, b, 0.021),
            point(d, b, 0.021),
            point(d, a, 0.021),
            tone(0x151e23, 0x52757b, glow * 0.61),
          );
          for (let j = 0; j < 3; j++) {
            const v = d - roll() * 1.82;
            g.tri(
              point(v, a, 0.038),
              point(v + 0.095, a, 0.038),
              point(v + 0.044, a + (b - a) * roll(), 0.038),
              tone(0x354047, d > 97 ? 0xf65645 : 0xbeaa78, roll() * 0.55),
            );
          }
        }
        // Loose blasted ore beside the sleepers, with an occasional bright face.
        for (let n = 0; n < 5; n++) {
          const v = d - roll() * 2,
            u = side * (2.56 + roll() * (width(v) * 0.85 - 2.56));
          const r = 0.07 + 0.55 * roll() ** 2;
          const low = point(v - r, u - r, -0.08),
            right = point(v - r * 0.7, u + r, -0.08),
            top = point(v, u, r * 1.21),
            back = point(v + r, u + 0.12, -0.08);
          g.tri(low, right, top, roll() < 0.15 ? ore : stone);
          g.tri(right, back, top, tone(stone, 0x212733, 0.4));
          g.tri(back, low, top, tone(stone, ore, 0.26));
        }
      }
    }
    previous = ring;
  }
}

function liftCage(g: G, path: Gallery) {
  const { point, angle, seed } = path;
  const { box, bar, stripe } = siteKit(g, ...point(0), angle, seed);
  box(0, 0.013, 0, 8.02, 0.24, 8.1, steel);
  for (let j = 0; j < 12; j++) box(0, 0.15, -3.72 + j * 0.66, 7.72, 0.035, 0.085, coal);
  box(0, 3.04, -4, 8.63, 6.3, 0.38, coal);
  box(0, 5.94, 0, 8.63, 0.41, 8.43, frame);
  box(0, 5.47, 3.92, 8.36, 0.53, 0.37, coal);
  stripe(0, 5.33, 3.71, 8.2);
  for (const side of sides) {
    box(side * 4.42, 2.93, 0, 0.68, 6.12, 8.45, frame);
    for (let i = 0; i < 5; i++) box(side * 4.09, 2.91, -3.27 + i * 1.64, 0.14, 5.91, 0.19, steel);
    box(side * 3.87, 2.73, 3.84, 0.45, 5.91, 0.66, orange);
    box(side * 2.31, 5.51, 0, 0.28, 0.18, 6.74, lamp);
    for (let j = 0; j < 4; j++) box(side * 3.87, 0.48 + j * 0.61, 3.48, 0.46, 0.29, 0.055, coal);
    bar([side * 3.81, 1.04, -3.4], [side * 3.81, 1.04, 3.71], 0.086, trim);
    box(side * 3.54, 1.6, 3.63, 0.52, 1.2, 0.32, steel);
    for (let j = 0; j < 3; j++) box(side * 3.54, 1.3 + j * 0.27, 3.45, 0.23, 0.12, 0.09, j === 2 ? signal : rust);
  }
}

function works(g: G, path: Gallery) {
  const { point, angle, seed, tangent } = path,
    r = random(seed + 857);
  // Wire, ventilation tube and ore rails follow every bend of the changing drift.
  for (let d = 4; d < 116; d += 2) {
    if (d < 107) {
      for (let j = 0; j < 2; j++) g.rod(point(d + j, -1.36, 0.065), point(d + j, 1.36, 0.065), 0.109, 0x57463c, 4);
      for (const sign of sides) {
        g.rod(point(d, sign * 0.94, 0.201), point(d + 2, sign * 0.94, 0.201), 0.08, steel, 4);
        g.rod(point(d, sign * 0.94, 0.256), point(d + 2, sign * 0.94, 0.256), 0.042, trim, 4);
      }
    }
    if (d < 102) {
      g.rod(point(d, 2.52, 4.28), point(d + 2, 2.52, 4.28), 0.388, d % 8 ? steel : 0x925835, 8);
      g.rod(point(d, 2.52, 4.28), point(d + 0.12, 2.52, 4.28), 0.426, frame, 8);
      for (let j = 0; j < 2; j++) {
        const link = (v: number) => point(v, -3.18 + 0.19 * j, 3.69 - 0.05 * j - 0.32 * sin(((v % 8) * Math.PI) / 8));
        g.rod(link(d), link(d + 2), 0.054, j ? coal : rust, 4);
      }
    }
  }
  for (const d of stops) {
    const { box, bar, stripe } = siteKit(g, ...point(d), angle, seed + d);
    const failed = d === 88 || d === 104;
    for (const side of sides) {
      const x = 3.54 * side;
      box(x, 0.38, 0, 0.77, 0.82, 0.93, steel);
      box(x, 2.2, 0, 0.37, 4.42, 0.52, frame);
      box(x, 2.41, -0.27, 0.1, 4.11, 0.06, trim);
      box(x, 1.17, -0.28, 0.39, 0.48, 0.071, d < 72 ? orange : rust);
      bar([x, 3.91, 0], [x * 0.62, 5.14, 0], 0.226, steel);
      bar([x, 2.75, 0], [x * 0.6, 4.94, 0], 0.094, rust);
      box(x * 0.88, 0.73, -0.04, 0.28, 0.67, 0.23, coal);
      box(x * 0.88, 0.76, -0.17, 0.19, 0.11, 0.04, failed ? rust : d > 80 ? '#fd5243' : signal);
      if (d === 8 || d === 64 || d === 96) {
        box(x * 0.85, 2.61, 0, 0.95, 1.12, 0.26, frame);
        for (let j = -1; j <= 1; j++)
          bar([x * 0.85 - 0.28, 2.8 + j * 0.25, -0.151], [x * 0.85, 2.63 + j * 0.25, -0.151], 0.055, yellow);
        for (let j = -1; j <= 1; j++)
          bar([x * 0.85 + 0.28, 2.8 + j * 0.25, -0.151], [x * 0.85, 2.63 + j * 0.25, -0.151], 0.055, yellow);
      }
    }
    box(0, 5.06, 0, 4.95, 0.32, 0.46, frame);
    if (d % 24 === 8) stripe(0, 4.921, -0.238, 4.6);
    box(0, 4.81, 0, 2.54, 0.24, 0.53, coal);
    for (const side of sides)
      box(side * 0.54, 4.7, -0.09, 0.96, 0.153, 0.43, failed ? steel : d < 56 ? lamp : d < 96 ? signal : '#ff7861');
    if (d === 8 || d === 56 || d === 96) {
      // Bay markers are face geometry. Write from right to left in local X as
      // the observer is looking towards positive local Z.
      const letters =
        d === 8
          ? ['111101101101111', '111001010010010']
          : d === 56
            ? ['111101101101111', '111101111101111']
            : ['111101101101111', '111101111001111'];
      g.box(...point(d, 0, 4.11), 1.64, 0.94, 0.19, coal, -angle);
      g.box(...point(d, 0, 4.59), 1.69, 0.064, 0.21, orange, -angle);
      for (const [digit, glyph] of letters.entries()) {
        for (let j = 0; j < glyph.length; j++)
          if (glyph[j] === '1') {
            const across = 0.365 - 0.73 * digit + 0.14 * (1 - (j % 3));
            g.box(
              ...point(d - 0.115, across, 4.39 - 0.14 * Math.floor(j / 3)),
              0.13,
              0.133,
              0.068,
              d === 96 ? '#ff785a' : bone,
              -angle,
            );
          }
      }
      for (const side of sides) g.box(...point(d, 0.66 * side, 4.69), 0.062, 0.63, 0.08, steel, -angle);
    }
    if (d === 40 || d === 64 || d === 96) {
      const { box, bar } = siteKit(g, ...point(d), tangent(d), seed + d);
      const x = d === 40 ? 4.87 : 2.54;
      box(x, 0.44, 1.21, 1.31, 0.36, 2.49, frame);
      for (const side of sides) {
        box(x + 0.64 * side, 1.08, 1.21, 0.09, 1.16, 2.47, orange);
        box(x, 1.08, 1.21 + 1.21 * side, 1.41, 1.16, 0.09, steel);
        box(x, 1.58, 1.21 + 1.29 * side, 1.43, 0.17, 0.06, yellow);
        if (side === 1)
          for (const end of sides)
            bar([x - 0.81, 0.28, 1.21 + end * 0.86], [x + 0.81, 0.28, 1.21 + end * 0.86], 0.32, coal, 8);
      }
      for (let j = 0; j < 12; j++)
        box(
          x + r() - 0.5,
          1.42 + r() * 0.37,
          0.25 + 1.92 * r(),
          0.43,
          0.44,
          0.49,
          j % 3 ? 0x474647 : 0x976853,
          r(),
          r(),
        );
    }
  }
  // A side pumping station discharges into the ditch below the railhead.
  const { crate, box, drum, bar, skin } = siteKit(g, ...point(40), tangent(40), seed + 40);
  for (const z of [-2.1, 1.1]) {
    skin(-4.94, z, 0.04, 3.8, 1.13, 1.01, steel, frame);
    for (const h of [0.42, 2.1, 3.47]) drum(-4.94, z, h, h + 0.11, 1.18, rust);
    drum(-4.94, z, 3.81, 4.1, 0.94, trim);
    bar([-4.94, 4, z], [-4.94, 4.62, z], 0.22, steel);
  }
  bar([-4.94, 4.62, -2.1], [-4.94, 4.62, 1.1], 0.22, steel);
  box(-3.86, 1.46, 1.13, 0.24, 1.77, 1.38, coal);
  for (let j = 0; j < 5; j++)
    box(-3.72, 1.22 + 0.2 * j, 1.15, 0.1, 0.045, j === 3 ? 0.7 : 1.11, j === 3 ? orange : signal);
  crate(4.81, -1.43, steel);
  crate(5, -2.81, frame);
  box(-4.94, 2.74, -3.23, 0.41, 0.68, 0.11, bone);
}

// The bore is still suspended from its gantry. The seam broke through its cage,
// along the old drill holes and back up the line supplying the ore carts.
function chamber(g: G, path: Gallery) {
  const { point, angle, seed, width } = path,
    roll = random(seed ^ 0xff3c);
  const { box, bar, skin, drum, cable, crate, stripe } = siteKit(g, ...point(130), angle, seed + 441);
  for (const side of sides) {
    const x = side * 6.4;
    for (const z of [-2.1, 2.1]) {
      box(x, 0.39, z, 1.4, 0.99, 1.4, steel);
      box(x, 5.66, z, 0.58, 10.74, 0.62, frame);
      for (let j = 0; j < 6; j++) {
        bar([x, 0.7 + j * 1.7, -z], [x, 2.33 + j * 1.7, z], 0.128, j % 2 ? rust : steel);
        box(x, 0.7 + j * 1.7, z, 0.77, 0.24, 0.76, orange);
      }
    }
    box(x, 10.88, 0, 1.14, 0.68, 5.24, steel);
    box(x, 5, -2.51, 0.39, 2.74, 0.11, '#fa5041');
    for (let j = 0; j < 2; j++) crate(side * (7.2 + 1.74 * j), -3.56, steel);
    cable([x, 0.91, -2.1], [side * 8.94, 5.2, 3.7], 0.59, 0.13);
    for (let j = 0; j < 3; j++) cable([x, 10.6, -2.31], [side * (2.18 + 0.15 * j), 7.3, -1.2], roll() * 0.91, 0.064);
    for (let i = 0; i < 5; i++) {
      box(x, 0.67, -4.5 - 1.81 * i, 0.085, 1.39, 0.099, steel);
      box(x, 0.88, -4.5 - 1.81 * i, 0.15, 0.18, 0.145, i === 4 ? lamp : yellow);
    }
    bar([x, 1.29, -4.48], [x, 1.29, -11.74], 0.077, rust);
  }
  for (const end of sides) {
    box(0, 11.43, 2.1 * end, 14.3, 0.68, 0.58, frame);
    box(0, 11.68, 2.1 * end, 14.41, 0.18, 0.7, rust);
    for (let i = -3; i <= 3; i++) box(i * 2, 11.1, 2.1 * end, 0.35, 0.46, 0.66, trim);
  }
  box(0, 11.99, 0, 5.47, 0.37, 5.01, steel);
  stripe(0, 11.21, -2.402, 10.08);
  skin(0, 0, 8.77, 11.8, 2.3, 2.22, steel, frame, 12);
  drum(0, 0, 8.67, 8.92, 2.57, rust, 12);
  skin(0, 0, 6.7, 8.71, 0.94, 2.28, coal, steel, 12);
  for (let j = 0; j < 3; j++) drum(0, 0, 7.2 + j * 0.35, 7.29 + j * 0.35, 1.46 + j * 0.237, orange, 10);
  drum(0, 0, 4.38, 6.72, 0.74, steel);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    bar([2.15 * cos(a), 11.64, 2.15 * sin(a)], [2.15 * cos(a), 8.88, 2.15 * sin(a)], 0.18, i % 3 ? frame : rust);
    if (i % 2 === 0) box(2.28 * cos(a), 9.96, 2.28 * sin(a), 0.18, 1.38, 0.18, '#ff553e');
  }
  const [cx, cy, cz] = point(130);
  for (let j = 0; j < 31; j++) {
    const a = (j * tau) / 31,
      r = 1.42 + roll() * 1.81,
      vx = cos(a),
      vz = sin(a);
    const h = 1.45 + roll() ** 2 * 4.24 + (j % 5 === 0 ? 4 : 0);
    crystal(g, cx + vx * r, cy, cz + vz * r, h, 0.23 + 0.079 * h, vx * h * 0.34, vz * h * 0.34, true);
    let last: Point = [cx + vx * r, cy + 0.46, cz + vz * r];
    for (let k = 1; k <= 7; k++) {
      const p: Point = [
        cx + vx * (r + k * 1.17) + (roll() - 0.5) * 0.52,
        cy + 0.11 + roll() * 0.2,
        cz + vz * (r + k * 1.17) + (roll() - 0.5) * 0.67,
      ];
      g.rod(last, p, 0.043 * (8 - k), vein[j % 5]!, 5);
      if (j % 4 === 0)
        g.rod([last[0], last[1] + 0.038 * (8 - k), last[2]], [p[0], p[1] + 0.043 * (8 - k), p[2]], 0.031, '#ff6650', 3);
      last = p;
    }
  }
  for (let d = 63; d < 141; d += 3)
    for (const side of sides) {
      if (roll() > sm((d - 60) / 50) + 0.12) continue;
      const h = (0.61 + 0.053 * (d - 60)) * (0.66 + roll());
      const u = (0.49 + roll() * 0.29) * width(d);
      const [x, y, z] = point(d, side * u);
      crystal(g, x, y, z, h, 0.13 * h, roll() - 0.5, roll() - 0.5, true);
      for (let j = 0; j < 3; j++)
        crystal(g, x + roll() - 0.5, y, z + roll() - 0.5, h * 0.38, 0.063 * h, roll() - 0.5, roll() - 0.5, false);
    }
}

export function drawGallery(g: G, op: Region, cam: Camera, t: number) {
  const path = alignment(op);
  const { point, distance, seed, revision } = path;
  const d = distance(cam);
  g.begin({ ...cam, skyTime: t, gallery: true }, false);
  g.cache(
    'ops-mine-gallery',
    () =>
      withFieldSeed(seed, () => {
        bedrock(g, op, path);
        liftCage(g, path);
        works(g, path);
        chamber(g, path);
      }),
    revision,
  );
  const pulse = 0.86 + 0.1 * sin(1.6 * t) + 0.04 * sin(3.8 * t);
  // The existing renderer has one radial source. Attach its soft spill to the
  // inspection lamp until the view passes beneath the broken end of the track.
  const amount = sm((d - 97) / 15);
  const tint = tone(tone(0xffc688, 0x7dc7d0, sm((d - 43) / 12)), 0xff452d, amount);
  const [x, y, z] = point(d + 3 + amount * 6, 0, 3.6);
  g.light(x, y, z, tint, 0.132 + 0.32 * pulse * amount, 7 + amount * 6);
  for (const station of stops) {
    if (station === 88 || station === 104 || Math.abs(d - station) > 27) continue;
    g.glow(
      ...point(station, 0, 4.61),
      1.38,
      station < 56 ? lamp : station < 96 ? signal : '#ff6245',
      0.33 * sm((27 - Math.abs(d - station)) / 9),
    );
  }
  if (d > 93)
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4;
      g.glow(
        ...point(130 + sin(a) * 3.55, cos(a) * 3.55, 1.3 + i * 0.33),
        2.91,
        '#ff331e',
        0.43 * pulse * sm((d - 93) / 9),
      );
    }
  const roll = random(seed + 4601);
  // Airborne ore dust gives way to red flecks at the drill. A slow leak falls
  // from the utility line beside the center, leaving the sightline open.
  for (let i = 0; i < 420; i++) {
    const v = roll() * 131,
      u = roll() * 5.9 - 2.95,
      h = roll() * 4.7,
      rate = 0.13 + 0.22 * roll();
    if (Math.abs(v - d) > 25) continue;
    const [x, y, z] = point(v, u + 0.07 * sin(i + t * rate * 2), 0.24 + ((h + rate * t) % 4.6));
    const col: Colour = v > 94 ? '#ff784b' : v < 56 ? '#b29d83' : '#96b3b7';
    g.tri([x - 0.013, y, z], [x + 0.013, y, z + 0.017], [x + 0.019, y + 0.032, z - 0.01], col);
  }
  for (let k = 0; k < 8; k++) {
    const v = 42 + k * 0.086;
    if (Math.abs(v - d) > 21) continue;
    const y = 4.1 * (1 - ((t * 0.99 + 0.137 * k) % 1) ** 2);
    g.tri(point(v, 2.51, y), point(v, 2.525, y + 0.012), point(v, 2.514, y + 0.16), 0x8aa8af);
  }
  g.end();
}
