// The buildings of a company town, each drawn in its own frame with its front at +z. Flood marks, snow roofs and sun
// screens change the profile of a colony even beyond the distance at which a window reads.
import { random } from './land.ts';
import { char, glass, sides, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim } from './siteKit.ts';
import type { Colour } from '../render/g.ts';
import type { Lot } from './townPlan.ts';

/** A pitched roof over a box `w` by `d`, its ridge running back from the front, with both gables closed. */
export function gable(
  c: Colony,
  [w, d]: readonly [number, number],
  y: number,
  ridge: number,
  cover: Colour,
  end: Colour,
  over = 0.6,
  ribs = Math.round(d / 2.6),
) {
  const u = w / 2 + over,
    v = d / 2 + over;
  for (const s of sides) {
    c.quad([0, y + ridge, -v], [s * u, y, -v], [s * u, y, v], [0, y + ridge, v], cover);
    c.box(s * u, y - 0.1, 0, 0.2, 0.3, 2 * v, frame);
    c.tri([0, y + ridge * 0.96, s * (d / 2)], [-w / 2, y, s * (d / 2)], [w / 2, y, s * (d / 2)], end);
    for (let i = 0; i <= ribs; i++) {
      const z = -v + (2 * v * i) / ribs;
      c.bar([0, y + ridge, z], [s * u, y, z], 0.07, frame, 3);
    }
  }
  c.box(0, y + ridge, 0, 0.26, 0.2, 2 * v, cover);
}
/** What each climate puts on a roof: its pitch over a span of 11 m, and its colour. */
function covering(c: Colony, own: Colour) {
  const { terrain } = c;
  return terrain === 'frost'
    ? { ridge: 3.6, cover: 0xcedde2 }
    : terrain === 'cinder' || terrain === 'desert'
      ? { ridge: 0.5, cover: own }
      : { ridge: 1.7, cover: own };
}
/** Panes in a dark frame, `n` of them, on the face at `z`. `out` is 1 for a front and -1 for a back. */
function glazing(c: Colony, x: number, y: number, z: number, n: number, out: number, broken: boolean) {
  const w = n * 1.02 + 0.3;
  c.box(x, y, z, w, 1.4, 0.2, coal);
  for (let i = 0; i < n; i++) {
    const u = x - w / 2 + 0.66 + i * 1.02,
      v = z + out * 0.13,
      roll = c.rnd();
    if (broken ? roll < 0.8 : roll < 0.16) continue;
    c.quad(
      [u - 0.43, y - 0.52, v],
      [u + 0.43, y - 0.52, v],
      [u + 0.43, y + 0.52, v],
      [u - 0.43, y + 0.52, v],
      !broken && roll > 0.82 ? lamp : glass,
    );
  }
  c.box(x, y + 0.82, z + out * 0.3, w + 0.1, 0.12, 0.7, c.paint);
}

function cottage(c: Colony, { broken, seed }: Lot) {
  const { box, quad, tri, terrain, paint, accent, wallTint, rnd, bar } = c;
  const stilts = terrain === 'ocean',
    snow = terrain === 'frost',
    hot = terrain === 'cinder' || terrain === 'desert';
  const base = stilts ? 1.85 : 0.43,
    h = base + (rnd() > 0.72 ? 6.45 : 3.4);
  const ridge = snow ? 3.6 : hot ? 0.38 : 1.31;
  const metal = broken ? 0x63504a : rnd() < 0.53 ? paint : steel;
  // The plinth sits below the floor beams. Broad contact shade under the
  // sill and an uneven run of paving connect the front step to the lane.
  const detail = random(seed);
  c.mat(0, 0, 10.5, 8.1, 0x393935);
  if (!stilts) box(0, 0.093, 0, 9.33, 0.21, 7.17, 0x353638);
  const start = 3.93 + (stilts ? 2.68 : 0.66);
  const door = -2.24;
  if (!broken) {
    for (let j = 0; j < 4; j++) {
      const t = j / 4,
        target = 6.2 * Math.sign(0);
      const u = door + (target - door) * t;
      const v = door + (target - door) * (t + 0.244);
      const dz = 0.33 * t;
      quad(
        [u, 0.062, start + dz],
        [v, 0.062, start + dz + 0.08],
        [v, 0.062, start + dz + 1.3],
        [u, 0.062, start + dz + 1.22],
        j === 1 ? 0x686051 : 0x716c61,
      );
    }
  }
  for (const side of sides) {
    for (const end of sides) {
      box(side * 4.35, h * 0.5, end * 3.35, 0.51, h + 0.08, 0.52, frame);
      if (stilts) {
        bar([side * 4.35, 0, end * 3.35], [side * 2.4, base, end * 3.35], 0.13, rust);
        box(side * 4.35, 0.46, end * 3.35, 0.54, 0.92, 0.55, 0x323933);
        box(side * 4.35, 0.95, end * 3.35, 0.58, 0.09, 0.59, 0x736c54);
      }
    }
    box(side * 4.57, (base + h) / 2, 0, 0.24, h - base - 0.06, 6.7, metal);
    for (let i = -2; i <= 2; i++) box(side * 4.71, (base + h) / 2, i * 1.18, 0.12, h - base - 0.12, 0.094, frame);
  }
  box(0, base - 0.14, 0, 9.83, 0.32, 7.54, frame);
  box(0, base + (h - base) / 2, 0, 8.95, h - base, 7, broken ? 0x6d5d52 : wallTint);
  box(0, h - 0.34, 0, 9.42, 0.39, 7.31, metal);
  for (let i = 0; i < 2; i++) {
    const y = base + 1.86 + i * 3.08;
    if (y > h) break;
    for (const end of sides) {
      box(1.67, y, end * 3.53, 4.57, 1.43, 0.2, coal);
      // Glazing sits within the existing dark frame. The visible front
      // face alone is enough for the inset glass.
      for (let j = 0; j < 4; j++) {
        const u = 0.13 + j * 1.02,
          v = end * 3.695;
        const colour = broken || rnd() < 0.36 ? coal : rnd() < 0.1 ? lamp : glass;
        if (colour !== coal)
          quad(
            [u - 0.435, y - 0.525, v],
            [u + 0.435, y - 0.525, v],
            [u + 0.435, y + 0.525, v],
            [u - 0.435, y + 0.525, v],
            colour,
          );
      }
      box(1.67, y + 0.81, end * 3.8, 4.59, 0.14, 0.85, metal);
      if (broken) box(1.69, y, end * 3.74, 4.23, 0.32, 0.12, rust, 0, 0, 0.31);
    }
  }
  box(-2.24, base + 1.29, 3.59, 2.24, 2.62, 0.21, coal);
  box(-2.24, base + 1.2, 3.71, 1.91, 2.37, 0.11, metal);
  box(-1.64, base + 1.26, 3.8, 0.12, 0.38, 0.13, trim);
  box(-2.24, base + 2.7, 3.74, 1.65, 0.12, 0.14, broken ? rust : lamp);
  const steps = stilts ? 8 : 2;
  for (let i = 0; i < steps; i++)
    box(-2.24, (base * (steps - i - 0.5)) / steps, 3.9 + i * 0.34, 2.4, base / steps, 0.37, steel);
  if (hot || rnd() < 0.67) c.awning(0, base + 2.97, 3.59, 8.54, hot ? 3.5 : 2.12, broken ? rust : accent);
  for (const s of sides) {
    const p = s * 5.35;
    quad([0, h + ridge, -4.17], [p, h, -4.17], [p, h, 4.17], [0, h + ridge, 4.17], snow ? 0xcedde2 : metal);
    box(p, h - 0.15, 0, 0.22, 0.32, 8.49, frame);
    tri([0, h + ridge, s * 3.57], [-5.35, h, s * 3.57], [5.35, h, s * 3.57], metal);
    for (let j = -2; j <= 2; j++) bar([0, h + ridge, j * 2], [p, h, j * 2], 0.071, snow ? trim : frame, 3);
  }
  box(0, h + ridge, 0, 0.23, 0.19, 8.48, metal);
  box(2.79, h + 0.82, -2.17, 0.76, 3.9, 0.91, steel);
  box(2.79, h + 2.78, -2.17, 1.08, 0.3, 1.16, frame);
  if (terrain === 'desert' || terrain === 'spore') {
    const tilt = Math.atan2(ridge, 5.35);
    for (let i = 0; i < 4; i++)
      box(-2.62, h + ridge * 0.52 + 0.21, -2.8 + i * 1.8, 4.27, 0.09, 1.64, 0x203b53, 0, 0, tilt);
    for (const s of sides) box(-2.62 + s * 1.55, h + ridge * (0.51 + s * 0.29) + 0.1, 0, 0.14, 0.26, 7.12, frame);
  }
  if (terrain === 'storm') {
    // Every roof on a storm planet has its own rod, and a strap to earth.
    bar([0, h + ridge, 3.4], [0, h + ridge + 2.7, 3.4], 0.06, steel, 4);
    bar([0, h + ridge, 3.4], [5.35, h, 3.6], 0.04, 0xb0744a, 3);
    bar([5.35, h, 3.6], [5.35, 0, 3.6], 0.04, 0xb0744a, 3);
  }
  // Tie the floor count to the facade. The rain heads leave streaks on
  // the cladding and the boarding varies without rerolling the next house.
  for (const side of sides) {
    const u = side * 4.16;
    const length = 0.39 + detail() * 0.79;
    tri(
      [u - 0.12, h - 0.57, 3.527],
      [u + 0.15, h - 0.57, 3.527],
      [u - 0.05, h - 0.57 - length, 3.527],
      broken ? 0x402b23 : 0x706456,
    );
    const jamb = side * 4.715;
    for (let j = -2; j <= 2; j++) {
      const v = j * 1.18 + 0.28;
      const l = 0.51 + detail() * 1.51;
      tri(
        [jamb, h - 0.55, v - 0.098],
        [jamb, h - 0.55, v + 0.18],
        [jamb, h - 0.55 - l, v - 0.018],
        broken ? 0x352421 : 0x494036,
      );
    }
  }
  if (broken) c.breach(2.4, 2.6, 9 + rnd() * 6, 6);
  else {
    // Raised rain barrel, roof leader, basin and intake, with an
    // enamelled bay marker on the opposite door jamb.
    const u = 5.19,
      v = 3.32;
    bar([u, h, v], [u, 1.24, v], 0.122, frame, 4);
    box(u, 0.71, v, 1.14, 1.48, 1.31, metal);
    box(u, 1.39, v, 1.24, 0.18, 1.42, frame);
    box(u, 0.52, v, 1.21, 0.2, 1.35, accent);
    box(-3.84, base + 1.96, 3.64, 0.68, 0.65, 0.18, accent);
    for (let i = 0; i < 1 + Math.floor(detail() * 3); i++)
      box(-4.03 + i * 0.18, base + 1.96, 3.75, 0.09, 0.35, 0.07, bone);
    if (!snow) {
      box(1.32, base + 0.56, 3.64, 2.9, 0.42, 0.36, steel);
      for (let i = 0; i < 3; i++) box(0.46 + 0.84 * i, base + 0.56, 3.85, 0.58, 0.18, 0.1, coal);
    }
  }
}

/** Three homes under one long roof, a shared porch down the front. */
function terrace(c: Colony, { broken, seed }: Lot) {
  const { box, bar, rnd, accent, paint } = c;
  const units = 3,
    wide = 6,
    base = c.terrain === 'ocean' ? 1.7 : 0.4,
    h = base + 3.3;
  const wall = tone(c.wallTint, 0x4b443d, 0.1 + 0.16 * rnd());
  const { ridge, cover } = covering(c, rnd() < 0.5 ? paint : steel);
  c.mat(0, 0, 19, 9, 0x393935);
  box(0, base / 2 - 0.1, 0, 18.2, base + 0.2, 7.2, base > 1 ? 0x333a35 : 0x4a4741);
  box(0, (base + h) / 2, 0, 18, h - base, 7, broken ? 0x6d5d52 : wall);
  for (let i = 0; i < units; i++) {
    const x = (i - (units - 1) / 2) * wide,
      own = [accent, paint, 0x9c4a38, 0x8a7a55][(seed + i) & 3]!;
    box(x - 1.7, base + 1.16, 3.56, 1.3, 2.3, 0.16, coal);
    box(x - 1.7, base + 1.12, 3.66, 1.06, 2.14, 0.08, broken && i % 2 ? rust : own);
    box(x - 1.7, base + 2.5, 3.66, 1, 0.12, 0.14, broken || rnd() < 0.4 ? rust : lamp);
    glazing(c, x + 0.9, base + 1.9, 3.54, 3, 1, broken);
    glazing(c, x, base + 1.9, -3.54, 3, -1, broken);
    if (i) box(x - wide / 2, (base + h) / 2, 0, 0.3, h - base + 0.1, 7.3, frame);
    box(x + 1.6, h + ridge * 0.66 + 0.8, -1.2, 0.7, 2.2, 0.7, tone(wall, 0x5a3b30, 0.5));
    // Steps, a bench or a barrel: each door keeps its own.
    for (let j = 0; j < 3; j++) box(x - 1.7, (base * (2.5 - j)) / 3, 5.4 + j * 0.34, 1.6, base / 3 + 0.02, 0.36, steel);
    const roll = rnd();
    if (roll < 0.35) box(x + 1, base + 0.34, 4.3, 1.7, 0.12, 0.5, 0x7c5b3d);
    else if (roll < 0.7) c.drum(x + 1.9, 4.4, base, base + 0.95, 0.34, own, 7);
  }
  box(0, base - 0.08, 4.5, 18, 0.18, 2, 0x5b4d3d);
  for (let i = 0; i <= units * 2; i++) {
    const x = -8.8 + (17.6 * i) / (units * 2);
    bar([x, base > 1 ? 0 : base, 5.3], [x, h - 0.5, 5.3], 0.09, frame);
    if (i % 2) box(x, base + 0.9, 5.34, 2.8, 0.08, 0.08, steel);
  }
  box(0, h - 0.36, 4.4, 18.6, 0.14, 2.2, broken ? rust : accent, 0, 0.14);
  // The roof runs along the row, so its ridge lies across the frame of a single gable.
  for (const s of sides) {
    c.quad([-9.5, h + ridge, 0], [9.5, h + ridge, 0], [9.5, h, s * 4.1], [-9.5, h, s * 4.1], cover);
    box(0, h - 0.1, s * 4.1, 19, 0.26, 0.2, frame);
    c.tri([s * 9, h + ridge * 0.95, 0], [s * 9, h, -3.6], [s * 9, h, 3.6], wall);
    for (let i = -4; i <= 4; i++) bar([i * 2.3, h + ridge, 0], [i * 2.3, h, s * 4.1], 0.06, frame, 3);
  }
  box(0, h + ridge, 0, 19, 0.2, 0.26, cover);
  if (broken) c.breach(5 - 10 * rnd(), 1, 8 + rnd() * 5, 7);
}

/** The meeting hall: the tallest gable in the town, with a clock, a bell mast and steps wide enough for everyone. */
function hall(c: Colony, { broken }: Lot) {
  const { box, bar, drum, quad, paint, accent } = c;
  const wall = tone(c.wallTint, 0xffffff, 0.12),
    snow = c.terrain === 'frost';
  const base = c.terrain === 'ocean' ? 1.8 : 0.7,
    h = base + 5.6,
    ridge = snow ? 5.4 : 4.2;
  c.mat(0, 0, 14, 21, 0x3e3d39);
  box(0, base / 2 - 0.1, 0, 12.4, base + 0.2, 18.4, 0x55524a);
  box(0, (base + h) / 2, 0, 11.8, h - base, 17.8, broken ? 0x6d5d52 : wall);
  box(0, base + 0.5, 0, 12, 1, 18, tone(paint, 0x25292a, 0.3));
  gable(c, [11.8, 17.8], h, ridge, snow ? 0xcedde2 : paint, broken ? 0x6d5d52 : wall, 0.8);
  for (const s of sides)
    for (let i = 0; i < 5; i++) {
      const z = -7 + i * 3.5;
      box(s * 6, (base + h) / 2, z + 1.75, 0.5, h - base, 0.5, frame);
      box(s * 5.93, base + 3.1, z, 0.16, 3, 1.3, coal);
      const u = s * 6.03;
      if (!broken || c.rnd() < 0.3)
        quad(
          [u, base + 1.7, z - 0.52],
          [u, base + 1.7, z + 0.52],
          [u, base + 4.5, z + 0.52],
          [u, base + 4.5, z - 0.52],
          i % 2 && !broken ? lamp : glass,
        );
    }
  // Porch, doors, clock and steps on the front.
  box(0, base + 1.6, 9, 3.4, 3.2, 0.24, coal);
  for (const s of sides) {
    box(s * 0.8, base + 1.5, 9.14, 1.46, 2.9, 0.1, accent);
    box(s * 0.2, base + 1.4, 9.24, 0.08, 0.7, 0.08, bone);
    bar([s * 3.1, 0, 11.2], [s * 3.1, base + 3.9, 11.2], 0.2, frame, 6);
    glazing(c, s * 4.1, base + 2.4, 8.94, 2, 1, broken);
  }
  box(0, base - 0.12, 10.2, 7, 0.24, 2.6, 0x5b4d3d);
  box(0, base + 4, 10.2, 7.4, 0.26, 3.2, paint);
  box(0, base + 4.2, 11.7, 7.4, 0.5, 0.2, accent);
  for (let i = 0; i < 4; i++) box(0, (base * (3.5 - i)) / 4, 11.7 + i * 0.36, 6, base / 4 + 0.02, 0.4, 0x6c685e);
  bar([0, h + 1.5, 8.9], [0, h + 1.5, 9.2], 1.05, bone, 14);
  box(0, h + 1.9, 9.24, 0.12, 0.8, 0.06, coal);
  box(0.24, h + 1.5, 9.24, 0.6, 0.12, 0.06, coal);
  // The bell mast stands over the ridge, where the whole valley sees it.
  const top = h + ridge;
  for (const s of sides)
    for (const t of sides) bar([s * 1.3, top - 1, 5 + t * 1.3], [s * 0.9, top + 3.6, 5 + t * 0.9], 0.14, frame);
  box(0, top + 0.5, 5, 3, 1.4, 3, wall);
  box(0, top + 3.7, 5, 2.6, 0.24, 2.6, paint);
  c.skin(0, 5, top + 3.8, top + 6, 1.7, 0.06, snow ? 0xcedde2 : accent, paint, 4);
  drum(0, 5, top + 1.9, top + 3, 0.55, 0x8d7a42, 8);
  bar([0, top + 5.9, 5], [0, top + 7.6, 5], 0.06, frame, 3);
  box(0, top + 7.6, 5, 0.24, 0.24, 0.24, broken ? rust : signal);
  if (broken) c.breach(2.6, 6, 15, 9);
}

/** The company store: a wide front of glass, a deep awning and its goods out on the step. */
function store(c: Colony, { broken, seed }: Lot) {
  const { box, bar, rnd, paint, accent } = c;
  const wall = tone(c.wallTint, 0x5a4a3c, 0.24);
  c.mat(0, 0, 13, 10, 0x3e3d39);
  box(0, 0.16, 0.6, 12.8, 0.4, 10.4, 0x5c5850);
  box(0, 2.6, -0.4, 12, 4.6, 8.4, broken ? 0x6d5d52 : wall);
  box(0, 5.1, 3.86, 12.4, 1.5, 0.3, paint);
  for (let i = 0; i < 6; i++) box(-3.4 + i * 1.36, 5.1, 4.05, 0.8, 0.8 - (i % 3) * 0.14, 0.08, bone);
  for (const s of sides) box(s * 6, 2.8, 0, 0.36, 5, 8.8, frame);
  box(0, 4.98, -0.4, 12.5, 0.3, 8.9, c.terrain === 'frost' ? 0xcedde2 : 0x4b4f4e);
  box(0, 1.9, 3.84, 11, 2.7, 0.12, coal);
  for (let i = 0; i < 4; i++) {
    const x = -4.05 + i * 2.7;
    if (i !== 2)
      c.quad(
        [x - 1.2, 0.9, 3.93],
        [x + 1.2, 0.9, 3.93],
        [x + 1.2, 3.1, 3.93],
        [x - 1.2, 3.1, 3.93],
        broken ? char : rnd() < 0.4 ? lamp : glass,
      );
    else box(x, 1.6, 3.95, 1.5, 2.5, 0.1, accent);
  }
  c.awning(0, 3.9, 3.9, 12, 2.8, broken ? rust : accent);
  for (let i = 0; i < 5; i++)
    c.crate(-5 + i * 1.8 + (i > 2 ? 2.4 : 0), 5.1, [steel, orange, paint][(seed + i) % 3]!, 0.3);
  box(3.4, 5.8, -2, 2.4, 1.3, 2, trim);
  bar([-4.6, 5, -3], [-4.6, 9.4, -3], 0.09, frame, 4);
  for (const y of [7.6, 8.6]) box(-4.6, y, -3, 1.7, 0.09, 0.09, trim);
  if (broken) c.breach(-2.6, 0, 10, 7);
}

/** An open-fronted repair shed: a hoist, a pit and whatever was on the ramp. */
function workshop(c: Colony, { broken }: Lot) {
  const { box, bar, paint, accent } = c;
  const { ridge, cover } = covering(c, paint);
  const wall = tone(paint, 0x4b4f4c, 0.4);
  c.mat(0, 0, 15, 12, 0x3c3d3b);
  box(0, 0.06, 0, 14.6, 0.16, 11.6, 0x4c4c48);
  box(0, 2.7, -5.4, 14, 5.2, 0.3, wall);
  for (const s of sides) {
    box(s * 6.9, 2.7, -1, 0.3, 5.2, 9, wall);
    for (const z of [-5.3, 0, 5.3]) box(s * 6.9, 2.7, z, 0.5, 5.3, 0.5, frame);
    for (let i = -3; i <= 3; i++) box(s * 7.08, 2.7, -1 + i * 1.2, 0.08, 5, 0.2, tone(paint, 0x20272a, 0.5));
  }
  gable(c, [14, 11], 5.3, ridge + 0.6, cover, wall, 0.5);
  box(0, 5, 5.5, 14.4, 0.7, 0.3, accent);
  for (let i = 0; i < 9; i++) box(-6 + i * 1.5, 5, 5.68, 0.7, 0.3, 0.04, i % 2 ? coal : bone);
  bar([0, 5.6, -5], [0, 5.6, 5], 0.2, 0xecb451, 4);
  bar([0, 5.6, 1.2], [0, 3.4, 1.2], 0.05, coal, 3);
  box(0, 3.2, 1.2, 0.4, 0.5, 0.4, orange);
  box(-3.4, 0.9, -4.6, 5.6, 1.6, 0.9, steel);
  for (let i = 0; i < 6; i++) box(-5.6 + i * 0.9, 1.96, -4.6, 0.5, 0.4, 0.5, [rust, trim, orange, coal][i % 4]!);
  // A truck body up on stands, its bonnet off.
  box(3, 1.5, -0.6, 2.2, 1.1, 4.4, broken ? rust : accent);
  box(3, 2.3, -1.6, 2, 0.7, 1.6, coal);
  for (const s of sides) for (const z of [-2, 1.2]) box(3 + s * 0.9, 0.5, z, 0.3, 0.9, 0.3, 0xecb451);
  c.light(-6.4, 7.4, 5.6, broken);
  if (broken) c.breach(-2, 1, 9, 7);
}

function tower(c: Colony) {
  const { box, bar, drum, skin, paint, accent, wallTint } = c;
  for (const s of sides)
    for (const t of sides) {
      bar([3.2 * s, 0, 3.2 * t], [2.15 * s, 10, 2.15 * t], 0.26, frame);
      bar([3.2 * s, 0.1, 3.2 * t], [-2.15 * s, 10, 2.15 * t], 0.12, rust);
      bar([3.2 * s, 0.1, 3.2 * t], [2.15 * s, 10, -2.15 * t], 0.12, steel);
      box(3.2 * s, 0.31, 3.2 * t, 1.17, 0.79, 1.17, steel);
    }
  drum(0, 0, -0.2, 10, 0.45, paint);
  drum(0, 0, 9.69, 10.14, 4.41, frame);
  skin(0, 0, 10, 15.5, 3.94, 3.94, paint, wallTint);
  drum(0, 0, 11.97, 12.61, 3.97, accent);
  skin(0, 0, 15.48, 17.06, 4.11, 0.55, steel, trim);
  drum(0, 0, 17.05, 17.37, 0.7, frame);
  // Inspection gallery and feed pipe continue down to the pump housing.
  drum(0, 0, 10.07, 10.31, 4.89, frame, 12);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      b = ((j + 1) * Math.PI) / 6;
    const u = 4.68 * Math.sin(a),
      v = 4.68 * Math.cos(a);
    bar([u, 10.23, v], [u, 11.41, v], 0.075, steel, 3);
    if (j !== 1) bar([u, 11.31, v], [4.68 * Math.sin(b), 11.31, 4.68 * Math.cos(b)], 0.1, accent, 3);
  }
  box(0, 1.81, 0, 5.3, 3.78, 4.72, paint);
  box(0, 3.72, 0, 5.89, 0.41, 5.01, frame);
  box(0, 1.44, 2.4, 3.71, 2.92, 0.24, steel);
  for (let i = 0; i < 4; i++) box(0, 0.61 + i * 0.57, 2.55, 3.47, 0.11, 0.16, char);
  drum(0, 0, 17.35, 20, 0.09, frame, 4);
  box(0, 19.91, 0, 0.27, 0.3, 0.27, orange);
  for (const s of sides) bar([3.2 + s * 0.44, 0, 3.44], [2.15 + s * 0.44, 10, 2.39], 0.068, frame);
  for (let j = 0; j < 22; j++) box(3.2 - j * 0.049, 0.32 + j * 0.46, 3.44 - j * 0.049, 0.91, 0.067, 0.11, bone);
}

export const homes = { cottage, terrace, hall, store, workshop, tower };
