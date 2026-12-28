// Two transverse bays open off the central passage. The raised power trunk
// still carries the original fittings, leaving the entire cross-aisle open.
import type { G } from '../render/g.ts';
import { raceways } from './courses.ts';
import { infestation } from './crystal.ts';
import { brokenVent, cables, rupture } from './damage.ts';
import { runDetails, terminal } from './fittings.ts';
import { arc, cap, ring } from './hull.ts';
import { abyss, brass, plate, seal } from './insignia.ts';
import { black, cold, copper, dark, edge, iron, reflected, seed, warm, wire } from './kit.ts';
import { beams, electric, faults, growth, wreckH } from './layout.ts';
import { deckPatch, type Ramps } from './incline.ts';
import { skin } from './skins.ts';
import { stamp } from './stamps.ts';

/** Suspended induction coils in the breaker room, memory drums in the archive. */
function drum(g: G, x: number, z: number, archive: boolean) {
  const light = archive ? cold : warm;
  g.box(x, 7.54, z, 3.8, 0.9, 3.8, abyss);
  g.rod([x, 4.16, z], [x, 7.59, z], 1.21, archive ? plate : copper, 12);
  for (let j = 0; j < 5; j++) {
    const y = 4.28 + j * 0.65;
    const active = !archive || j === 0;
    const collar = j % 2 ? iron : dark;
    g.rod([x, y, z], [x, y + 0.34, z], 1.44, active ? reflected(collar, light, 0.175) : collar, 12);
    if (active) g.rod([x, y - 0.12, z], [x, y - 0.04, z], 1.3, light, 12);
  }
  if (archive) {
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      g.box(x + 1.4 * Math.sin(a), 5.89, z + 1.4 * Math.cos(a), 0.18, 2.6, 0.13, j % 3 ? black : '#6ebdbf', a);
    }
  }
  g.rod([x, 3.96, z], [x, 4.16, z], 1.29, black, 12);
  ring(g, [x, 3.95, z], 0.86, 0.76, 12, 0, 12, light);
  ring(g, [x, 3.95, z], 0.64, 0.22, 12, 0, 12, archive ? '#476474' : '#735843');
  for (const d of [-1, 1])
    wire(
      g,
      [
        [x, 4.52, z + d * 1.36],
        [x, 4.31, z + d * 2.2],
        [x, 5.16, z + d * 3.5],
        [x, 7.81, z + d * 4.7],
      ],
      0.098,
      black,
    );
}

// A compression gallery bridges each dog-leg. Its steel bears on the
// 4.83 m bulkheads. Leave the centre clear for the player's jump arc.
function conduit(g: G, s: number, archive: boolean, ramps: Ramps) {
  const z = archive ? -40 : s < 0 ? -18.7 : -28.3;
  const x = 14.94 * s;
  const depth = archive ? 3.68 : 5.45;
  const light = archive ? cold : warm;
  g.box(x, 5.04, z, 5.4, 0.46, depth, black);
  for (const side of [-1, 1]) {
    const u = x + side * 1.35;
    g.tile(
      skin('roof', 0),
      [u - 1.35, 4.8, z - depth / 2],
      [u + 1.35, 4.8, z - depth / 2],
      [u + 1.35, 4.8, z + depth / 2],
      [u - 1.35, 4.8, z + depth / 2],
    );
    g.box(u, 6.46, z, 0.27, 3.05, 0.29, iron);
    g.box(u, 4.76, z, 0.24, 0.18, depth, reflected(iron, light, 0.22));
    g.box(u, 4.65, z, 0.09, 0.04, depth * 0.65, light);
    const lip = x + side * 2.72;
    g.box(lip, 4.97, z, 0.19, 0.75, depth, iron);
    g.box(lip + 0.103 * side, 4.92, z, 0.022, 0.33, depth * 0.9, dark);
    for (let j = -3; j <= 3; j++) {
      const v = z + j * 0.33;
      g.box(lip + side * 0.131, 4.92, v, 0.05, 0.29, 0.11, j % 3 ? edge : light, 0, 0.35);
    }
    // Flayed cable jacket in the archive. A few strands of the
    // infestation reach the opposite trunk, well above the incline.
    const a = lip + side * 0.04;
    const tone = archive ? '#792232' : copper;
    wire(
      g,
      [
        [a, 4.98, z - 1.6],
        [a + 0.3, 4.72, z - 1.17],
        [a + 0.39, 4.54, z + 0.02],
        [a + 0.22, 4.76, z + 1.11],
        [a, 5.03, z + 1.46],
      ],
      0.05,
      tone,
    );
  }
  const trace = (id: number, start: number, end: number, center: number, width: number, lift: number) =>
    deckPatch(
      g,
      ramps,
      stamp(id),
      s < 0 ? -end : start,
      s < 0 ? -start : end,
      center - width / 2,
      center + width / 2,
      lift,
    );
  if (archive) {
    // The search party's drag marks disappear into isolation. A separate
    // interrupted trail leads from the failed cold store to the recorder.
    if (s < 0) {
      trace(1, 9.17, 15.96, -35.17, 1.09, 0.029);
      trace(1, 13.96, 15.91, -35.58, 1.65, 0.032);
      trace(8, 13.18, 15.68, -40.62, 1.39, 0.036);
    } else {
      trace(1, 12.06, 15.52, -44.17, 1.36, 0.029);
      trace(1, 16.79, 19.62, -40.5, 1.21, 0.03);
    }
  } else {
    trace(2, 10.74, 13.8, z + s * 0.66, 1.04, 0.03);
    trace(0, 15.52, 18.3, z - s * 0.83, 1.66, 0.029);
  }
}

export function hangar(g: G, a: number, b: number, archive: boolean, ramps: Ramps): void {
  const z = archive ? -40 : -24,
    light = archive ? cold : warm;
  const random = seed(136 + a);
  const here = (v: number) => v >= a && v < b;
  // Tile at deck-panel scale even at the far ends. The seams run out
  // towards the two stations, perpendicular to the old passage.
  for (let u = a; u < b; u += 2.5) {
    const v = u + 2.5;
    for (let x = -30; x < 30; x += 2.5) {
      const y = x + 2.5;
      const deck = skin('deck', Math.floor(random() * 4));
      if (archive || x < -5 || x >= 5 || u < -26 || u >= -21) deckPatch(g, ramps, deck, x, y, u, v);
      g.tile(skin('roof', 0), [x, 8, u], [y, 8, u], [y, 8, v], [x, 8, v]);
    }
    for (const s of [-1, 1]) {
      const x = s * 30;
      for (let y = 0; y < 8; y += 4)
        g.tile(skin('wall', Math.floor(random() * 4)), [x, y + 4, u], [x, y + 4, v], [x, y, v], [x, y, u]);
      g.box(s * 29.85, 4, u, 0.28, 8, 0.16, reflected(dark, light, 0.055));
      g.box(s * 29.68, 4.1, u, 0.12, 1.77, 0.081, light);
    }
  }
  for (const d of [-1, 1]) {
    const v = d < 0 ? b : a;
    cap(g, v, 30, 8, 4, wreckH, d);
    arc(g, 4, wreckH, v, 0.23, 0.44, true);
    seal(g, 0, 6.39, v + 0.06 * d, 1.09, d);
    for (const s of [-1, 1]) {
      // Lower wall components stay in the unplayable metre outside
      // the navigation bounds. The braces cantilever over the aisle.
      // Both rails stop a centimetre behind the face of the door's post, which they run into.
      g.box(17 * s, 0.31, v + d * 0.175, 25.8, 0.62, 0.35, black);
      g.box(17 * s, 3.23, v + d * 0.175, 25.8, 0.4, 0.35, plate);
      g.box(17 * s, 3.21, v + d * 0.37, 25.8, 0.08, 0.03, archive ? '#357b88' : brass);
      for (let i = 0; i < 6; i++) {
        const x = (5 + i * 4.75) * s;
        g.box(x, 4, v + d * 0.33, 0.64, 8, 0.59, black);
        g.box(x, 3.44, v + d * 0.66, 0.46, 5.7, 0.16, i % 2 ? reflected(iron, light, 0.09) : iron);
        g.box(x, 1.6, v + d * 0.76, 0.16, 1.6, 0.08, i % 2 ? light : edge);
        g.box(x, 6.4, v + d * 1.98, 0.51, 0.51, 4.82, plate, 0, -0.69 * d);
        for (const y of [0.96, 2.91, 4.4]) g.box(x, y, v + 0.61 * d, 0.77, 0.22, 0.4, dark);
        if (i < 5) {
          g.box(x + 2.38 * s, 5.26, v + 0.24 * d, 3.78, 2.01, 0.26, abyss);
          // The reveal shades the bottom blades. A working headlamp picks
          // out the first two edges, warmer on the breaker side.
          for (let j = 0; j < 5; j++) {
            const blade = i % 3 && j >= 3 ? reflected(iron, light, j === 4 ? 0.22 : 0.09) : j ? iron : dark;
            g.box(x + 2.38 * s, 4.54 + j * 0.35, v + 0.44 * d, 3.66, 0.13, 0.17, blade);
          }
          g.box(x + 2.38 * s, 6.36, v + 0.24 * d, 2, 0.13, 0.24, i % 3 ? light : edge);
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    conduit(g, s, archive, ramps);
    const mid = (b + a) * 0.5;
    g.box(s * 2.59, 5.01, mid, 1.84, 0.38, b - a, dark);
    g.box(s * 3.28, 4.73, mid, 0.22, 0.19, b - a, iron);
    for (const u of [a + 2.5, mid, b - 2.5]) {
      g.box(s * 2.59, 6.42, u, 0.34, 3.16, 0.25, plate);
      g.box(s * 3.28, 4.65, u, 0.26, 0.18, 1.9, light);
    }
    const lamp = archive ? -41 : -21;
    g.box(s * 3.28, 4.01, lamp, 0.28, 1.65, 0.23, black);
    g.box(s * 3.28, 3.18, lamp, 0.43, 0.16, 0.47, cold);
    for (const q of [-1, 1]) {
      const v = mid + q * 4;
      g.box(16.8 * s, 7.36, v, 26.4, 0.56, 0.55, iron);
      g.rod([3.6 * s, 6.91, v], [30 * s, 6.91, v], 0.18, copper, 6);
    }
    for (const x of [8.5, 18.5, 26]) drum(g, s * x, z, archive);
    terminal(g, s, z, 30);
    // At the opposing walls each icon is visible from the far wing.
    const x = s * 29.42;
    g.tile(
      skin('badge', 0),
      [x, 6.96, z - s * 1.36],
      [x, 6.96, z + s * 1.36],
      [x, 4.06, z + s * 1.36],
      [x, 4.06, z - s * 1.36],
    );
  }
  for (const vent of beams) if (here(vent[1])) brokenVent(g, vent);
  for (const e of electric) if (here(e[2])) cables(g, e, 4, wreckH);
  for (const [s, v] of faults) if (here(v)) rupture(g, s, v, 30);
  for (const [s, v, ceil] of growth) if (here(v)) infestation(g, s, v, 30, 8, ceil);
  runDetails(g, a, b, true);
  raceways(g, ramps, archive);
}
