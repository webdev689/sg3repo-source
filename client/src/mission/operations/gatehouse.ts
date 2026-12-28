// The two booths outside a gate look across the road at each other. Every fitting is local to the same shell
// that cityParts reads, so the glass, counter and traffic markings turn with it even in a reflected city.
import type { checkpoint } from './cityStreets.ts';
import { colony, sides, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, walls } from './facades.ts';
import { bone, coal, frame, glazed, insetKit, lamp, rust, steel, trim, yellow } from './siteKit.ts';

type Shell = ReturnType<typeof checkpoint>[number];

/** Precast block with a battered foot, two lifting slots and diagonal paint under the cap on both faces. */
function stop(c: Colony, { w, h, d }: Shell) {
  const { box, quad, paint, accent } = c;
  const half = w / 2,
    foot = d / 2,
    face = foot - 0.105;
  const { pane, at } = walls(c, half, face);
  box(0, 0.13, 0, w, 0.26, d, 0x5f6058);
  box(0, (h + 0.26) / 2, 0, w, h - 0.26, face * 2, 0x84857c);
  box(0, h + 0.04, 0, w + 0.06, 0.12, face * 2 + 0.06, accent);
  for (const s of sides) {
    const v = s * foot,
      z = s * face;
    quad([-half, 0.26, v], [half, 0.26, v], [half, 0.59, z], [-half, 0.59, z], 0x686960);
    for (const end of sides) {
      const x = end * half;
      c.tri([x, 0.26, v], [x, 0.26, z], [x, 0.59, z], steel);
    }
    const f = s > 0 ? 0 : 2;
    pane(f, -half + 0.08, half - 0.08, 0.62, 1.02, 0.012, coal);
    for (let j = 0; j < 6; j++) {
      const a = -1.5 + j * 0.51;
      quad(
        at(f, a, 0.63, 0.023),
        at(f, a + 0.23, 0.63, 0.023),
        at(f, a + 0.44, 1.01, 0.023),
        at(f, a + 0.21, 1.01, 0.023),
        j === 2 ? paint : yellow,
      );
    }
    for (const u of [-0.86, 0.86]) pane(f, u - 0.19, u + 0.19, 0.045, 0.19, foot - face + 0.01, coal);
  }
}

/** The order in checkpoint is a booth and its block on the left, then the pair on the right. */
export function gatehouse(city: Colony, shell: Shell, seed: number, index: number) {
  const { x, z, w, h, d, yaw } = shell;
  const c = colony(insetKit(city, x, z, yaw, seed + index), city.terrain);
  if (h < 2) return stop(c, shell);
  const { box, paint, accent, wallTint } = c;
  const { pane, slab, len, at } = walls(c, w / 2, d / 2);
  const road = index % 4 === 0 ? 1 : 3,
    outer = 4 - road;
  const worn = hash(seed, index, 9) < 0.33;
  const finish = worn ? tone(paint, 0x443529, 0.55) : paint;
  box(0, h / 2, 0, w, h, d, wallTint);
  box(0, 0.17, 0, w + 0.12, 0.34, d + 0.12, frame);
  box(0, 1.06, 0, w + 0.045, 0.17, d + 0.045, finish);
  for (const s of sides)
    for (const t of sides) box(s * (w / 2 - 0.05), 1.54, t * (d / 2 - 0.05), 0.2, 2.58, 0.2, steel);

  // Narrow panes behind a black gasket. The road window has a tray and a sliding service hatch.
  for (const f of [0, road, outer]) {
    const l = len(f) - 0.19;
    pane(f, -l, l, 1.2, 2.47, 0.018, coal);
    const n = f === 0 ? 2 : 3;
    for (let j = 0; j < n; j++) {
      const u = -l + (2 * l * j) / n,
        v = u + (2 * l) / n;
      const hatch = f === road && j === 1;
      pane(f, u + 0.05, v - 0.05, hatch ? 1.68 : 1.31, 2.37, 0.04, glazed(j % 2 ? 0x405e62 : 0x29434b));
      pane(f, u + 0.05, v - 0.05, 2.22, 2.27, 0.054, trim);
    }
    slab(f, 0, 1.22, 0.055, l * 2 + 0.08, 0.09, 0.15, steel);
    if (f === road) {
      slab(f, 0, 1.29, 0.11, 1.2, 0.08, 0.29, trim);
      pane(f, -0.43, 0.43, 1.37, 1.57, 0.042, frame);
      pane(f, -0.28, 0.28, 1.41, 1.51, 0.055, worn ? rust : lamp);
    }
    if (worn && f !== road) for (const y of [1.36, 1.61, 1.86]) slab(f, 0, y, 0.068, 2 * l, 0.18, 0.065, finish);
  }

  // The back faces the wall. A narrow door and the intake beside it leave no suggestion of a way through.
  pane(2, -1.06, 0.21, 0.2, 2.4, 0.065, coal);
  pane(2, -0.96, 0.11, 0.24, 2.32, 0.08, finish);
  pane(2, -0.8, -0.05, 1.51, 2.08, 0.09, glazed(0x28383e));
  slab(2, -0.04, 1.16, 0.12, 0.07, 0.28, 0.1, trim);
  pane(2, 0.39, 1.04, 0.5, 1.27, 0.036, coal);
  for (let j = 0; j < 4; j++) pane(2, 0.45, 0.98, 0.56 + 0.18 * j, 0.65 + 0.18 * j, 0.05, steel);
  // The approach shows a tally for this gate over a scuffed panel. Both booths carry the same count.
  pane(0, -1.08, 1.08, 0.42, 0.91, 0.018, finish);
  for (let j = 0; j <= Math.floor(index / 4); j++) {
    const u = -0.97 + 0.36 * j;
    c.quad(
      at(0, u, 0.46, 0.034),
      at(0, u + 0.18, 0.46, 0.034),
      at(0, u + 0.33, 0.86, 0.034),
      at(0, u + 0.15, 0.86, 0.034),
      bone,
    );
  }
  for (let j = 0; j < 3; j++) {
    const u = 0.61 + 0.16 * j;
    c.tri(at(0, u, 0.9, 0.032), at(0, u + 0.08, 0.9, 0.032), at(0, u, 0.57 + 0.23 * hash(seed, index, j), 0.032), rust);
  }

  // Two roof profiles share the old overhang. One has a sun hood, the other a ribbed air handler.
  const hood = hash(seed, index, 16) < 0.5;
  box(0, h + 0.045, 0, w + 0.6, 0.12, d + 0.6, frame);
  box(0, h + 0.147, 0, w + 0.45, 0.095, d + 0.48, finish);
  if (hood) {
    box(0, h + 0.205, d / 2 + 0.17, w + 0.55, 0.11, 0.26, accent);
    box(0, h - 0.085, d / 2 + 0.23, w + 0.56, 0.19, 0.09, finish, 0, -0.19);
  } else {
    box(0, h + 0.195, -0.34, 1.97, 0.09, 2.23, steel);
    const top = h + 0.25;
    for (let j = 0; j < 5; j++) {
      const v = -1.29 + j * 0.42;
      c.quad([-0.86, top, v], [0.86, top, v], [0.86, top, v + 0.21], [-0.86, top, v + 0.21], coal);
    }
  }
  slab(0, 0, 2.59, 0.08, 1.66, 0.18, 0.19, coal);
  pane(0, -0.73, 0.73, 2.54, 2.64, 0.187, worn ? rust : lamp);
}
