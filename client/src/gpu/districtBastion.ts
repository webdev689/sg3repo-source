import type { DistrictMesh } from './districtMesh.ts';

import { sides, iron, night, frost, warm, violet, dusk, pulse, steel, enclosure } from './terraceFrame.ts';

// Forward observation bunkers look along the avenue. Each embrasure has an armored hood,
// staggered blast shutters, and a recessed band of narrow vision blocks.
function watchtower(mesh: DistrictMesh, side: number, z: number, h: number, floor = 0) {
  const x = 6.85 * side;
  const rise = h - floor;
  // The inner pair bear on the gallery above the end of the range. The firing marks
  // underneath and the walkway along the gallery stay clear all the way to the last pier.
  mesh.box(x, floor + rise / 2, z, 3.4, rise, 3.7, steel);
  mesh.box(x, floor + rise * 0.48, z - 1.88, 2.53, rise * 0.91, 0.13, dusk);
  mesh.box(x, floor + rise * 0.48, z - 1.98, 1.99, rise * 0.89, 0.1, violet);
  mesh.glyph(x, floor + rise * 0.6, z - 2.06, 1.54);
  if (!floor) mesh.block(x, z, 4.34, 4.56);
  else mesh.box(x, floor + 0.15, z, 4.77, 0.3, 4.89, iron, 6);
  for (const a of sides) {
    for (const b of sides) {
      mesh.beam([x + a * 1.96, floor + 0.22, z + b * 2.03], [x + a * 1.41, h - 1, z + b * 1.6], 0.55, frost, 6);
      mesh.box(x + a * 1.84, floor + 0.46, z + b * 1.89, 0.75, 0.92, 0.74, iron);
    }
    mesh.box(x + a * 0.75, floor + rise * 0.22, z - 2.05, 0.09, rise * 0.35, 0.05, pulse, 11);
  }
  mesh.box(x, h - 0.92, z, 4.15, 0.54, 4.45, iron);
  mesh.box(x, h - 0.37, z, 5.21, 0.72, 5.24, frost, 6);
  mesh.box(x, h + 0.74, z, 4.59, 1.59, 4.58, night, 0);
  for (const i of [-2, -1, 0, 1, 2]) {
    mesh.box(x + i * 0.87, h + 0.76, z - 2.3, 0.72, 0.77, 0.06, '#8563aa', 11);
    mesh.box(x - side * 2.3, h + 0.76, z + i * 0.87, 0.06, 0.77, 0.72, '#8563aa', 11);
  }
  mesh.box(x, h + 1.61, z, 5.67, 0.38, 5.75, steel, 6);
  mesh.box(x, h + 1.86, z, 5.14, 0.18, 5.24, violet);
  mesh.box(x - side * 1.44, h + 2.4, z, 1.5, 1, 1.5, iron);
  mesh.tube([x, h + 1.95, z], [x, h + 5.8, z], 0.09, frost, 6, 5);
  mesh.tube([x, h + 5.8, z], [x, h + 6.06, z], 0.12, '#ff6148', 11, 5);
  mesh.box(x, h + 4.57, z, 1.69, 0.12, 0.13, steel);
  // An armored wall panel with a glazed inspection slot faces the lane.
  const inner = x - side * 1.7;
  mesh.box(inner, floor + 2.45, z, 0.14, 4.81, 2.68, iron);
  mesh.box(inner - side * 0.14, floor + 2.62, z, 0.21, 1.76, 2.42, dusk);
  mesh.box(inner - side * 0.26, floor + 2.62, z, 0.07, 0.73, 2.31, night);
  for (let i = -2; i <= 2; i++) {
    mesh.box(inner - side * 0.32, floor + 2.62, z + i * 0.46, 0.06, 0.5, 0.28, '#684982', 11);
    mesh.box(inner - side * 0.09, floor + 1.14 + i * 0.15, z, 0.14, 0.08, 1.81, steel, 6);
  }
  for (const a of sides) mesh.box(inner - side * 0.31, floor + 2.62 + a * 0.69, z, 0.66, 0.21, 2.56, frost, 6);
  // Downward-facing floods under the front rim.
  for (const a of sides) {
    mesh.box(x + a * 1.75, h - 0.77, z - 2.42, 0.74, 0.48, 0.49, night);
    mesh.box(x + a * 1.75, h - 0.82, z - 2.68, 0.55, 0.26, 0.04, warm, 11);
  }
  mesh.lamp(x - side * 1.9, h - 1.62, z - 2.7, 9, warm);
}

// Optics on a gimballed base over the parapet. Dual objective lenses and a narrow status strip.
function rangefinder(mesh: DistrictMesh, side: number, z: number, h: number) {
  const x = 5.42 * side;
  const front = z - 2.05;
  mesh.tube([x, h, front], [x, h + 0.28, front], 0.82, iron, 6, 10);
  mesh.tube([x, h + 0.28, front], [x, h + 0.43, front], 0.68, violet, 1, 10);
  mesh.tube([x - 0.96, h + 0.94, front], [x + 0.96, h + 0.94, front], 0.31, steel, 6, 8);
  mesh.box(x, h + 0.95, front, 1.54, 1.11, 1.43, frost, 6);
  mesh.box(x, h + 0.95, front - 0.77, 1.39, 0.87, 0.22, night);
  mesh.box(x, h + 1.56, front, 1.66, 0.16, 1.86, iron);
  mesh.box(x, h + 1.56, front - 0.94, 0.82, 0.06, 0.04, pulse, 11);
  for (const a of sides) {
    const lens = x + a * 0.32;
    mesh.tube([lens, h + 0.94, front - 0.85], [lens, h + 0.94, front - 1.18], 0.29, steel, 6, 8);
    mesh.tube([lens, h + 0.94, front - 1.18], [lens, h + 0.94, front - 1.23], 0.22, dusk, 0, 8);
    mesh.tube([lens, h + 0.94, front - 1.23], [lens, h + 0.94, front - 1.24], 0.14, pulse, 11, 8);
  }
}

function barricade(mesh: DistrictMesh, x: number, z: number) {
  mesh.block(x, z, 1, 2.12);
  mesh.box(x, 0.26, z, 0.91, 0.52, 2.01, iron);
  mesh.box(x, 0.89, z, 0.48, 0.86, 1.78, violet);
  mesh.box(x, 1.4, z, 0.69, 0.22, 2.04, frost, 6);
  for (const a of sides) {
    mesh.box(x, 0.81, z + a * 0.91, 0.6, 1.21, 0.2, steel);
    mesh.box(x, 0.86, z + a * 1.031, 0.23, 0.69, 0.05, pulse, 11);
    mesh.box(x + a * 0.254, 1.04, z, 0.04, 0.1, 1.59, pulse, 11);
    for (const b of sides)
      mesh.beam([x + a * 0.39, 0.16, z + b * 0.64], [x + a * 0.23, 1.42, z + b * 0.37], 0.16, frost, 6);
  }
}

// The range opens towards the parade lane. Its targets sit at different heights
// and depths on overhead carriers, with a continuous backstop behind all three.
function targetGallery(mesh: DistrictMesh) {
  mesh.block(-8.47, 26.4, 1.62, 11.76);
  mesh.box(-8.94, 1.98, 26.4, 0.63, 3.95, 11.73, night);
  mesh.box(-8.51, 0.42, 26.4, 0.45, 0.84, 11.72, steel);
  mesh.box(-8.53, 3.93, 26.4, 0.51, 0.19, 11.72, violet);
  for (let i = 0; i < 3; i++) {
    const z = 22.77 + 3.63 * i;
    const y = i === 1 ? 2.48 : i === 0 ? 1.89 : 1.52;
    const x = i === 1 ? -8.45 : i === 0 ? -7.99 : -8.24;
    mesh.box(-8.58, 2.35, z, 0.12, 2.8, 3.37, dusk);
    mesh.box(-8.51, 3.65, z, 0.08, 0.11, 3.19, pulse, 11);
    mesh.box(-7.42, 4.48, z, 3.51, 0.21, 0.32, steel, 6);
    for (const mount of [-8.81, -6.03]) mesh.box(mount, 4.72, z, 0.26, 0.34, 0.21, frost, 6);
    mesh.box(x, 4.21, z, 0.76, 0.36, 1.21, frost, 6);
    mesh.box(x, 4.17, z, 0.8, 0.13, 0.34, violet);
    for (const a of sides) {
      mesh.box(x, (4.05 + y) / 2, z + a * 0.46, 0.13, 4.05 - y, 0.13, steel, 6);
      mesh.box(-8.47, 2.32, z + a * 1.68, 0.17, 2.94, 0.1, frost, 6);
    }
    const disc = (offset: number, radius: number, color: string, mat: number) => {
      mesh.tube([x + offset, y, z], [x + offset + 0.055, y, z], radius, color, mat, 12);
    };
    disc(0, 0.94, iron, 6);
    disc(0.055, 0.82, frost, 1);
    disc(0.11, 0.69, night, 0);
    disc(0.165, 0.54, violet, 0);
    disc(0.22, 0.39, night, 0);
    disc(0.275, 0.21, '#ff875a', i === 0 ? 54 : 11);
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 2;
      mesh.box(
        x + 0.19,
        y + 0.63 * Math.cos(angle),
        z + 0.63 * Math.sin(angle),
        0.09,
        k % 2 ? 0.065 : 0.32,
        k % 2 ? 0.32 : 0.065,
        pulse,
        11,
      );
    }
    // The first target has an enclosed laser demonstrator on the
    // overhead carriage. The beam never crosses a walking lane at eye level.
    if (i === 0) {
      mesh.box(-5.94, 4.15, z, 0.48, 0.61, 0.46, dusk, 6);
      mesh.tube([-5.94, 4.16, z], [-6.35, 3.7, z], 0.14, frost, 6);
      mesh.tube([-6.31, 3.75, z], [-6.42, 3.61, z], 0.101, warm, 44);
    }
    // Recessed stance box with just the four corners marked.
    for (const a of sides)
      for (const b of sides) {
        mesh.box(-4.63 + a * 0.67, 0.022, z + b * 1.16, 0.55, 0.019, 0.097, frost, 0);
        mesh.box(-4.63 + a * 0.89, 0.022, z + b * 0.87, 0.11, 0.019, 0.47, frost, 0);
      }
    mesh.box(-6.1, 0.022, z, 0.08, 0.019, 2.74, '#ec905b', 0);
    for (let k = 0; k <= i; k++) mesh.box(-6.54, 0.022, z + (k - i / 2) * 0.25, 0.36, 0.02, 0.125, warm, 0);
  }
  mesh.box(-5.96, 4.47, 20.13, 4.39, 0.81, 0.39, night);
  mesh.sign(-5.96, 4.47, 19.91, 3.83, 0.49, 'TARGET GALLERY', pulse);
  mesh.box(-5.96, 4.93, 20.13, 4.48, 0.13, 0.44, violet);
}

function trainingYard(mesh: DistrictMesh) {
  const x = 5.89,
    z = 26.41;
  // Painted sparring circle, with a clear turnout on both ends of the equipment rack.
  mesh.tube([x, 0.013, z], [x, 0.026, z], 2.41, dusk, 0, 20);
  mesh.tube([x, 0.026, z], [x, 0.036, z], 2.31, frost, 0, 20);
  mesh.tube([x, 0.036, z], [x, 0.045, z], 2.23, iron, 0, 20);
  mesh.tube([x, 0.045, z], [x, 0.052, z], 0.62, violet, 0, 12);
  mesh.block(8.75, z, 0.9, 5.44);
  // Hydraulic hoist over the fitter's bench. Mark the corners and keep the
  // underbody above the player's head. Detached turret sits on the bench.
  mesh.box(8.79, 0.51, z, 0.92, 1.02, 5.39, night);
  mesh.box(8.76, 1.055, z, 1.06, 0.05, 5.4, steel, 6);
  for (const side of sides) {
    const station = z + 1.7 * side;
    mesh.box(8.34, 0.55, station, 0.15, 0.78, 1.66, violet);
    mesh.box(8.25, 0.78, station, 0.06, 0.09, 1.24, pulse, 11);
    mesh.tube([9.08, 0, station], [9.08, 1.9, station], 0.2, steel);
    mesh.tube([9.08, 1.22, station], [9.08, 2.38, station], 0.12, frost);
    mesh.beam([9.05, 1.39, station], [7.51, 2.11, station], 0.18, violet);
    mesh.box(7.4, 2.14, station, 3.65, 0.16, 0.67, steel, 6);
    for (const a of sides) {
      const lift = 7.42 + a * 1.12;
      mesh.box(lift, 2.23, station, 0.69, 0.06, 0.91, night);
      for (const end of sides) mesh.box(lift, 2.33, station + end * 0.44, 0.68, 0.16, 0.12, warm);
    }
    for (let i = 0; i < 9; i++) {
      mesh.box(5.81 + i * 0.34, 2.14, station - 0.34, 0.15, 0.145, 0.018, i % 2 ? warm : night);
    }
  }
  mesh.box(8.8, 1.36, z + 2.26, 0.8, 0.41, 0.68, violet);
  mesh.box(8.38, 1.36, z + 2.26, 0.03, 0.17, 0.45, pulse, 44);
  mesh.lamp(7.55, 1.97, z, 3.7, pulse, 0.94);
  // Padded torsos on spring-loaded struts. The open underside and banded
  // strike zones distinguish these from living commanders at a glance.
  for (const side of sides) {
    const row = z + side * 3.27;
    const post = x - side * 0.37;
    mesh.block(post, row, 1.27, 1.27);
    mesh.tube([post, 0, row], [post, 0.24, row], 0.61, steel, 6, 8);
    mesh.tube([post, 0.24, row], [post, 0.36, row], 0.49, violet, 1, 8);
    mesh.tube([post, 0.36, row], [post, 1.15, row], 0.13, night, 6, 6);
    for (let i = 0; i < 4; i++)
      mesh.tube([post, 0.48 + i * 0.095, row], [post, 0.52 + i * 0.095, row], 0.18, frost, 6, 6);
    mesh.box(post, 1.32, row, 0.43, 0.89, 0.61, violet);
    mesh.box(post, 1.66, row, 0.49, 0.36, 1.07, steel, 6);
    mesh.box(post, 1.99, row, 0.26, 0.52, 0.29, iron);
    mesh.box(post, 2.11, row, 0.47, 0.48, 0.46, frost, 6);
    mesh.box(post - 0.25, 2.12, row, 0.08, 0.16, 0.4, dusk);
    mesh.box(post - 0.23, 1.39, row, 0.14, 0.67, 0.67, frost);
    mesh.tube([post - 0.31, 1.45, row], [post - 0.38, 1.45, row], 0.23, dusk, 0, 8);
    mesh.tube([post - 0.38, 1.45, row], [post - 0.43, 1.45, row], 0.12, '#ff875a', 11, 8);
    for (const a of sides) {
      mesh.beam([post, 1.63, row + 0.49 * a], [post - 0.32, 1.23, row + 0.55 * a], 0.25, violet);
      mesh.box(post - 0.36, 1.25, row + 0.55 * a, 0.29, 0.27, 0.21, frost, 6);
      mesh.box(x, 0.06, z + side * 1.34 + a * 0.13, 1.32, 0.014, 0.09, pulse, 11);
    }
  }
  mesh.box(5.88, 4.47, 20.13, 3.88, 0.81, 0.39, night);
  mesh.sign(5.88, 4.47, 19.91, 3.48, 0.48, 'DRILL YARD', pulse);
  mesh.box(5.88, 4.93, 20.13, 3.96, 0.13, 0.44, violet);
}

export function dorset(mesh: DistrictMesh) {
  enclosure(mesh, iron, violet, 12);
  targetGallery(mesh);
  trainingYard(mesh);
  // Drill markings lead the eye to the inner gate. Keep the central crossing unbroken.
  for (const side of sides) {
    for (const [z, length] of [
      [15.46, 12.2],
      [33.91, 3.73],
    ] as const) {
      mesh.box(side * 3.17, 0.013, z, 0.12, 0.024, length, frost, 0);
      mesh.box(side * 3.47, 0.013, z, 0.26, 0.024, length, violet, 0);
    }
    for (let i = 0; i < 9; i++) {
      const z = 11 + i * 2.86;
      mesh.box(side * 2.38, 0.013, z, 0.39, 0.024, 0.1, frost, 0);
      mesh.box(side * 1.47, 0.013, z, 0.75, 0.024, 0.08, '#858597', 0);
      mesh.box(side * 1.13, 0.013, z - 0.24, 0.07, 0.024, 0.4, '#858597', 0);
    }
    // Armory vaults alternate with deep support piers along each flank.
    for (let i = 0; i < 4; i++) {
      const z = 12.44 + i * 6.42;
      const y = 9 + (i % 3) * 1.37;
      mesh.box(side * 10.29, y * 0.5, z, 1.4, y, 6.34, steel);
      mesh.block(side * 10.1, z, 1.8, 6.42);
      mesh.box(side * 9.54, 2.12, z, 0.2, 4.24, 5.48, dusk);
      for (const t of sides) {
        mesh.box(side * 9.39, 2.04, z + 1.21 * t, 0.15, 4.04, 2.34, iron, 6);
        mesh.box(side * 9.29, 2.44, z + 1.21 * t, 0.1, 0.21, 2.32, violet);
        mesh.box(side * 9.38, y * 0.5, z + 2.94 * t, 0.39, y, 0.42, frost);
      }
      mesh.box(side * 9.25, 4.62, z, 0.98, 0.64, 5.48, violet);
      mesh.box(side * 9.11, 4.25, z, 0.31, 0.08, 3.73, i % 2 ? pulse : warm, 11);
      mesh.box(side * 9.46, 6.52, z, 0.31, 1.84, 5.14, night);
      for (let k = -2; k <= 2; k++) {
        mesh.box(side * 9.28, 6.48, z + k * 0.94, 0.13, 1.44, 0.29, steel, 6);
        mesh.box(side * 9.17, y + 0.18, z + k * 1.19, 0.89, 0.82, 0.86, iron);
      }
      mesh.box(side * 9.29, y - 0.47, z, 1.55, 0.56, 6.42, frost, 6);
    }
    watchtower(mesh, side, 15.4, 7.1);
    watchtower(mesh, side, 32.8, 11.6, 5.36);
    rangefinder(mesh, side, 32.8, 13.56);
    rangefinder(mesh, side, 15.4, 9.06);
    // Suspended standards face the checkpoint, forward of the elevated gallery.
    for (const z of [23.1, 28.63]) {
      mesh.box(side * 7.35, 10.68, z, 4.75, 0.16, 0.19, steel, 6);
      mesh.beam([side * 9.47, 8.01, z], [side * 6.03, 10.68, z], 0.21, iron);
      mesh.box(side * 5.96, 8.79, z - 0.17, 1.81, 3.71, 0.18, violet);
      for (const a of sides) mesh.box(side * 5.96 + a * 0.79, 8.79, z - 0.27, 0.05, 3.71, 0.04, frost);
      mesh.glyph(side * 5.96, 9.45, z - 0.31, 1.29);
      for (const a of sides)
        mesh.beam([side * 5.96, 7.52, z - 0.29], [side * 5.96 + a * 0.63, 7.96, z - 0.29], 0.11, frost);
    }
    barricade(mesh, 3.88 * side, side > 0 ? 20.2 : 32.7);
    // Elevated gallery with sight lines into the parade ground.
    mesh.box(side * 7.75, 5.1, 26.48, 3.84, 0.52, 17.8, steel, 6);
    mesh.box(side * 5.85, 5.68, 23.98, 0.23, 0.7, 12.72, violet);
    mesh.box(side * 5.85, 6.56, 23.98, 0.16, 0.14, 12.72, frost);
    for (let i = 0; i <= 5; i++) mesh.box(side * 5.85, 6.29, 17.72 + i * 2.5, 0.13, 1, 0.18, steel);
    for (const z of [20, 32.8]) {
      mesh.beam([side * 9.37, 2.64, z], [side * 6.25, 4.91, z], 0.38, steel, 6);
      mesh.box(side * 6.34, 4.76, z, 0.22, 0.12, 3.7, pulse, 11);
      mesh.box(side * 6.22, 2.76, z, 0.57, 5.49, 0.62, frost);
      mesh.box(side * 6.22, 0.48, z, 0.96, 0.96, 1.09, iron);
      mesh.block(side * 6.22, z, 0.96, 1.09);
    }
    mesh.lamp(side * 6.12, 3.96, 26.4, 8, pulse);
    mesh.box(side * 6.23, 4.73, 26.4, 0.32, 0.12, 8.62, pulse, 11);
  }
  for (const side of sides) keep(mesh, side);
}

// The former command gate is open. Its tall pylons enclose the sides of the
// Consortium building, with shuttered vaults under the diagonal braces.
function keep(mesh: DistrictMesh, side: number) {
  const x = side * 9.69;
  mesh.box(x, 9.86, 36.59, 2.42, 19.72, 2.51, iron);
  mesh.box(x, 10.43, 35.19, 1.47, 17.41, 0.32, frost, 6);
  mesh.box(x, 10.56, 34.97, 0.59, 16.06, 0.21, dusk);
  mesh.box(x, 10.56, 34.83, 0.15, 15.36, 0.08, pulse, 11);
  mesh.box(x, 19.62, 36.59, 2.72, 0.52, 2.77, violet);
  mesh.box(x, 19.92, 36.59, 2.19, 0.12, 2.11, pulse, 11);
  mesh.lamp(x, 3.5, 33.82, 7, pulse);
  mesh.block(x, 41.62, 2.68, 12.76);
  mesh.box(x, 6.23, 42.89, 2.17, 12.46, 10.27, night);
  for (let i = 0; i < 4; i++) {
    const z = 39.1 + i * 2.48;
    mesh.box(side * 8.58, 3.19, z, 0.24, 6.38, 2.31, steel, 6);
    mesh.box(side * 8.42, 3.2, z, 0.11, 6.36, 0.14, violet);
    mesh.box(side * 8.57, 7.68, z, 0.31, 1.62, 2.31, dusk);
    mesh.box(side * 8.39, 7.72, z, 0.061, 0.14, 1.98, pulse, 11);
    mesh.beam([side * 8.56, 9.03, z - 1.16], [side * 8.56, 12.32, z + 1.16], 0.33, frost);
  }
  // The paired chevrons face down the drill line below each observation cabin.
  const inside = side * 6.85;
  mesh.box(inside, 6.21, 30.65, 2.05, 1.42, 0.16, night);
  for (const y of [5.75, 6.23])
    for (const a of sides) mesh.beam([inside, y, 30.53], [inside + a * 0.81, y + 0.44, 30.53], 0.16, frost);
}
