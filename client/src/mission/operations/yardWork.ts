// The working ground of a colony: what is grown, stored, mended and sold in its yards. Each piece is drawn in its own
// frame with its front at +z, on ground that is level at y=0.
import { cos, sin } from '../field/kit.ts';
import { container } from './cityYards.ts';
import { vehicle } from './cityStreets.ts';
import { char, sides, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import type { Level } from './facades.ts';
import { bone, coal, frame, glazed, lamp, orange, rust, steel, trim, yellow } from './siteKit.ts';
import { piled, vehicleOn } from './townCover.ts';
import type { Lot } from './townPlan.ts';

function stall(c: Colony) {
  const { box, bar, quad, tri, rnd, paint, accent } = c;
  for (const s of sides) for (const t of sides) bar([s * 3.4, 0, t * 1.91], [s * 3.4, 2.86, t * 1.91], 0.091, frame);
  for (let i = 0; i < 7; i++)
    for (const side of sides) {
      const a = -3.78 + 1.08 * i,
        b = side * 2.18;
      quad([a, 2.81, b], [a + 1.08, 2.81, b], [a + 1.08, 3.56, 0], [a, 3.56, 0], i % 2 ? bone : paint);
      tri([a, 2.81, b], [a + 1.08, 2.81, b], [a + 0.54, 2.48, b], i % 2 ? bone : accent);
    }
  box(-0.88, 0.51, 0.64, 5.04, 1.1, 1.9, frame);
  box(-0.88, 1.05, 0.64, 5.24, 0.17, 2.01, trim);
  for (let i = 0; i < 7; i++) box(-2.81 + i * 0.66, 1.29, rnd(), 0.51, 0.33, 0.75, i % 3 ? rust : paint, rnd() * 0.33);
}

function garden(c: Colony, { broken }: Lot) {
  const { box, bar, rnd, accent } = c;
  for (let i = 0; i < 4; i++) {
    const x = -3.9 + i * 2.6;
    box(x, 0.16, 0, 1.7, 0.36, 6.6, 0x4a3d32);
    for (let j = 0; j < 6; j++) {
      if (broken && rnd() < 0.5) continue;
      const h = 0.24 + 0.5 * rnd();
      box(x, 0.3 + h / 2, -2.8 + j * 1.12, 1.1, h, 0.7, [0x58643e, 0x6e7840, 0x725b39, 0x4a5b3f][(i + j) % 4]!, rnd());
    }
  }
  for (const s of sides) {
    for (let i = 0; i <= 4; i++) box(-5.4 + i * 2.7, 0.5, s * 3.9, 0.12, 1, 0.12, 0x6b5a43);
    box(0, 0.76, s * 3.9, 10.8, 0.09, 0.07, 0x7c6a4e);
    box(0, 0.4, s * 3.9, 10.8, 0.09, 0.07, 0x7c6a4e);
  }
  // Washing on a line at the end of the beds.
  bar([5.2, 0, -3.4], [5.2, 2.1, -3.4], 0.07, frame, 3);
  bar([5.2, 0, 3.4], [5.2, 2.1, 3.4], 0.07, frame, 3);
  c.cable([5.2, 2.05, -3.4], [5.2, 2.05, 3.4], 0.2, 0.02);
  for (let i = 0; i < 4; i++) box(5.2, 1.5, -2.2 + i * 1.4, 0.04, 0.9, 0.8, [bone, accent, c.paint, trim][i]!);
}

/** A tunnel of glass over three beds, one pane in six gone. */
function glasshouse(c: Colony, { broken }: Lot) {
  const { box, bar, quad, rnd } = c;
  c.mat(0, 0, 8, 19, 0x4a4b46);
  const ribs = 7,
    arc = 6;
  const at = (i: number, k: number): [number, number, number] => {
    const a = (Math.PI * k) / arc;
    return [-3.6 * cos(a), 0.7 + 3.4 * sin(a), -9 + (18 * i) / ribs];
  };
  for (let i = 0; i <= ribs; i++)
    for (let k = 0; k < arc; k++) {
      bar(at(i, k), at(i, k + 1), 0.07, trim, 3);
      if (i === ribs || rnd() < (broken ? 0.6 : 0.12)) continue;
      quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), glazed((i + k) % 3 ? 0x5d8078 : 0x6f8f80));
    }
  for (const s of sides) {
    box(s * 3.6, 0.4, 0, 0.24, 0.8, 18.2, 0x6d6a60);
    box(s * 2.1, 0.4, 0, 1.4, 0.8, 16.4, 0x4a3d32);
    for (let i = 0; i < 9; i++)
      box(
        s * 2.1,
        1.1,
        -7.2 + i * 1.8,
        1.2,
        0.6 + rnd() * 0.7,
        1,
        broken ? 0x5b4a35 : i % 3 ? 0x5f7a45 : 0x7c8d4a,
        rnd(),
      );
    box(s * 1, 1.4, 9.04, 0.12, 2.6, 0.14, frame);
  }
  box(1.91, 1.3, 9.02, 1.7, 2.3, 0.08, glazed(0x6f8f80));
  box(0, 2.7, 9.04, 2.2, 0.14, 0.16, c.accent);
}

/** Two banks of panels on a tilting frame. */
function solar(c: Colony, { broken }: Lot) {
  const { box, bar, rnd } = c;
  for (const x of [-5, 0, 5]) {
    bar([x, 0, -1.1], [x, 2.1, -1.1], 0.1, steel, 4);
    bar([x, 0, 1.1], [x, 0.9, 1.1], 0.1, steel, 4);
    box(x, 0.05, 0, 0.9, 0.24, 3.4, 0x55534b);
  }
  for (let i = 0; i < 6; i++) {
    const down = rnd() < (broken ? 0.5 : 0.05);
    const x = -5.3 + i * 2.12;
    box(x, down ? 0.25 : 1.6, down ? 1.6 : 0, 2, 0.1, 3.9, down ? char : glazed(0x1c3a58), 0, down ? 0.1 : 0.5);
    if (!down) box(x + 1.05, 1.66, 0, 0.07, 0.12, 3.96, trim, 0, 0.5);
  }
  box(6.4, 0.7, -0.6, 0.6, 1.3, 0.8, c.accent);
}

function tank(c: Colony, { broken }: Lot) {
  c.mat(0, 0, 6.6, 6.6);
  c.tank(0, 0, 5.6, 2.6);
  c.bar([2.4, 0.5, 1.4], [3.2, 0.5, 3], 0.16, broken ? rust : c.accent, 6);
  c.box(3.1, 0.7, 2.6, 0.5, 1.2, 0.5, steel);
}

const paints = [0x7b8583, 0x9c5a3c, 0x3f5b63, 0xb7aa8b, 0x5b5f52, 0x8b3f36];
function truck(c: Colony, lot: Lot, level: Level = 0) {
  const { broken, seed } = lot;
  vehicle(
    c,
    { x: 0, z: 0, yaw: seed % 2 ? Math.PI : 0, kind: vehicleOn(lot), paint: paints[seed % 6]!, wreck: broken },
    level,
  );
}

function stack(c: Colony, lot: Lot, level: Level = 0) {
  for (const { x, y, z, seed } of piled(lot)) container(c, x, y, z, true, seed, level);
  if (lot.broken && !level) c.breach(2, 2.8, 6, 5);
}

/** Pressed bodies in a pile with an axle, tyres and a door left over. */
function scrap(c: Colony, { seed }: Lot) {
  const { box, bar, rnd } = c;
  for (let i = 0; i < 11; i++) {
    const level = i < 6 ? 0 : i < 9 ? 1 : 2,
      n = [6, 3, 2][level]!,
      k = i - [0, 6, 9][level]!;
    const x = level === 0 ? -2.6 + (k % 3) * 2.6 : (k - (n - 1) / 2) * 2.7,
      z = level === 0 ? (k < 3 ? -1.5 : 1.5) : 0;
    const paint = tone(paints[(seed + i) % 6]!, 0x3a2c26, 0.24 + 0.3 * rnd());
    box(x, 0.56 + level * 1.06, z, 2.5, 1, 2.7, paint, rnd() * 0.3 - 0.15);
    box(x, 0.84 + level * 1.06, z, 2.56, 0.16, 2.2, char, rnd() * 0.2);
  }
  // The tyres lie by twos, one on another.
  for (let i = 0; i < 3; i++) {
    const x = -4 + rnd() * 8,
      z = 3 + rnd() * 0.8;
    for (const y of i ? [0, 0.26] : [0]) bar([x, y, z], [x, y + 0.24, z], 0.46, coal, 8);
  }
  box(3.9, 0.7, 2.9, 1.2, 1.3, 0.09, paints[(seed + 3) % 6]!, 0.4, 0.3);
  c.rubble(0, 0, 4.6, 3.6, 12, 0.8);
}

function tent(c: Colony, { broken, seed }: Lot) {
  const { box, bar, quad, tri } = c;
  const cloth = [0x8a8468, 0xb3ab92, 0x6f7a6a][seed % 3]!;
  box(0, 0.06, 0, 6, 0.16, 8, 0x55503f);
  const top = broken ? 1.5 : 3;
  for (const s of sides) {
    quad([0, top, -3.8], [0, top, 3.8], [s * 2.5, 1.5, 3.8], [s * 2.5, 1.5, -3.8], cloth);
    quad(
      [s * 2.5, 1.5, -3.8],
      [s * 2.5, 1.5, 3.8],
      [s * 2.8, 0.1, 3.8],
      [s * 2.8, 0.1, -3.8],
      tone(cloth, 0x2f2d28, 0.2),
    );
    for (const z of [-3.8, 0, 3.8]) bar([s * 2.6, 1.4, z], [s * 3.2, 0, z], 0.03, bone, 3);
  }
  tri([0, top, -3.8], [-2.5, 1.5, -3.8], [2.5, 1.5, -3.8], cloth);
  quad([-2.5, 1.5, -3.8], [2.5, 1.5, -3.8], [2.8, 0.1, -3.8], [-2.8, 0.1, -3.8], cloth);
  const lip = broken ? 1.5 : 2.18;
  for (const s of sides) {
    tri([0, top, 3.8], [0, lip, 3.8], [s * 1.36, lip, 3.8], cloth);
    quad([s * 2.5, 1.5, 3.8], [s * 1.36, lip, 3.8], [s * 1.55, 0.1, 3.8], [s * 2.8, 0.1, 3.8], cloth);
  }
  if (!broken) {
    box(0, 2.55, 3.84, 0.66, 0.21, 0.05, c.accent);
    box(0, 2.55, 3.84, 0.21, 0.66, 0.05, c.accent);
  }
  if (!broken) box(-1.4, 0.4, -1, 1, 0.5, 2.2, 0x6c7466);
}

/** Two pumps under a flat roof on four columns. */
function canopy(c: Colony, { broken }: Lot) {
  const { box, drum } = c;
  c.mat(0, 0, 13, 9, 0x47484a);
  for (const s of sides) {
    for (const t of sides) box(s * 5, 2.4, t * 3, 0.44, 4.8, 0.44, frame);
    box(s * 2.2, 0.24, 0, 1.3, 0.36, 4.4, 0x6a6a64);
    box(s * 2.2, 1.2, 0, 0.8, 1.7, 1.1, s < 0 ? c.paint : c.accent);
    box(s * 2.2, 1.7, 0.58, 0.6, 0.5, 0.06, broken ? char : lamp);
    drum(s * 2.2, 1.7, 0.3, 1.2, 0.1, yellow, 5);
    box(s * 2.4, 4.72, 0, 1.8, 0.1, 4, broken ? rust : lamp);
  }
  box(0, 5.2, 0, 13, 0.8, 9, c.paint);
  box(0, 5.2, 0, 13.1, 0.24, 9.1, bone);
  box(-4.6, 6.6, 3.6, 2.6, 2, 0.3, c.accent);
  box(-4.6, 6.6, 3.78, 1.5, 1.1, 0.06, bone);
}

function cabin(c: Colony, { broken }: Lot) {
  c.cabin(0, 0, broken ? rust : c.paint);
  c.box(4.6, 0.7, -1, 0.9, 1.4, 1.6, orange);
}

export const works = { stall, garden, glasshouse, solar, tank, truck, stack, scrap, tent, canopy, cabin };
