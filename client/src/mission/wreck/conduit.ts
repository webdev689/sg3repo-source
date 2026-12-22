// The wake-room bulkhead. The last intact pieces are the two door posts and the
// bus tray overhead. Keep all authored coordinates in ship space, like the crew.
import type { G, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { wisp } from '../field/paint.ts';
import {
  black,
  copper,
  dark,
  edge,
  floor,
  iron,
  max,
  mix,
  rope,
  seed,
  sin,
  steel,
  tint,
  warm,
  type P3,
} from './kit.ts';
import { skin } from './skins.ts';
import { drawRupture } from './conduitBlast.ts';

const amber = '#ffa24a',
  enamel = '#c68947',
  hot = '#fff8d5',
  cyan = '#84fff5';

function frame(g: G) {
  for (const side of [-1, 1]) {
    const x = side * 3.28;
    g.box(x, 2.38, 425.92, 0.24, 4.76, 0.35, black);
    g.box(x, 2.31, 426.1, 0.21, 4.62, 0.1, edge);
    for (let i = 0; i < 6; i++) {
      g.box(x, 0.35 + i * 0.71, 426.16, 0.18, 0.67, 0.05, iron);
      g.box(x, 0.12 + i * 0.71, 426.19, 0.12, 0.038, 0.02, copper);
    }
    g.box(x, 2.77, 426.2, 0.21, 0.59, 0.07, black);
    g.box(x, 2.77, 426.24, 0.065, 0.42, 0.02, '#ff7644');
    g.box(x, 2.77, 426.256, 0.02, 0.4, 0.016, warm);
    for (const h of [2.6, 2.94]) g.box(x, h, 426.27, 0.16, 0.024, 0.05, steel);
  }
  g.box(0, 4.4, 425.91, 6.8, 0.9, 0.32, dark);
  g.box(0, 4.02, 426.04, 6.7, 0.17, 0.16, black);
  for (let j = -4; j <= 4; j++) {
    const x = j * 0.71;
    g.box(x, 4.28, 426.12, 0.67, 0.38, 0.13, iron);
    g.box(x, 4.36, 426.19, 0.58, 0.14, 0.02, black);
    g.box(x, 4.275, 426.2, 0.55, 0.018, 0.016, steel);
    for (const d of [-1, 1]) g.box(x + d * 0.18, 4.36, 426.2, 0.045, 0.16, 0.04, copper);
  }
  // Exclusion line across the deck in front of the bus.
  g.box(1.64, 0.017, 426.92, 2.82, 0.015, 0.22, black);
  for (let i = 0; i < 13; i++) {
    const x = 0.29 + i * 0.208;
    g.quad(
      [x, 0.027, 426.82],
      [x + 0.105, 0.027, 426.82],
      [x + 0.205, 0.027, 427.02],
      [x + 0.1, 0.027, 427.02],
      i % 4 === 2 ? '#987039' : enamel,
    );
  }
}

// The load is taken by a deep rib between each replaceable pressure plate.
// Seams in the shutters line up with the joints in the two rows of plates.
function pressureWall(g: G) {
  g.box(0, 2.04, 425.83, 6.63, 4.1, 0.19, black);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.56;
    for (let j = 0; j < 2; j++) {
      const y = 1 + j * 1.99;
      g.box(x, y, 425.93, 1.46, 1.95, 0.075, iron);
      g.tile(
        skin('wall', (i + 2 * j) % 4),
        [x - 0.71, y + 0.952, 425.97],
        [x + 0.71, y + 0.952, 425.97],
        [x + 0.71, y - 0.952, 425.97],
        [x - 0.71, y - 0.952, 425.97],
      );
      for (const sign of [-1, 1]) {
        g.box(x + sign * 0.668, y, 425.98, 0.032, 1.9, 0.03, edge);
        for (const h of [-0.87, 0.87]) {
          const u = x + sign * 0.59;
          g.box(u, y + h, 425.993, 0.14, 0.14, 0.048, dark, 0, 0, 0.785);
          g.rod([u, y + h, 426.01], [u, y + h, 426.047], 0.036, steel);
        }
      }
    }
    g.box(x, 2, 426.015, 1.48, 0.145, 0.13, dark);
    g.box(x, 2.03, 426.087, 1.22, 0.02, 0.01, edge);
    g.box(x, 0.16, 426.018, 1.49, 0.31, 0.14, iron);
    g.tile(
      skin('seam', i),
      [x - 0.546, 0.27, 426.091],
      [x + 0.546, 0.27, 426.091],
      [x + 0.546, 0.057, 426.091],
      [x - 0.546, 0.057, 426.091],
    );
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.56;
    g.box(x, 2, 426, 0.12, 4, 0.13, dark);
    g.box(x - 0.034, 2, 426.075, 0.03, 4, 0.02, steel);
    for (const y of [0.48, 1.99, 3.62]) {
      g.box(x, y, 426.079, 0.28, 0.22, 0.066, iron);
      g.box(x, y, 426.116, 0.16, 0.07, 0.03, copper);
    }
  }
  // Identification enamel, maintenance rail and worn locking dogs.
  g.box(-0.785, 2.79, 425.99, 0.91, 0.95, 0.048, dark);
  g.tile(
    skin('badge', 0),
    [-1.2, 3.21, 426.017],
    [-0.37, 3.21, 426.017],
    [-0.37, 2.38, 426.017],
    [-1.2, 2.38, 426.017],
  );
  g.box(-1.18, 1.37, 426.044, 3.5, 0.12, 0.092, black);
  g.box(-1.18, 1.37, 426.1, 3.5, 0.08, 0.021, copper);
  for (const x of [-2.76, -2.13, -1.48, -0.76, -0.09, 0.39]) {
    g.box(x, 1.37, 426.122, 0.095, 0.19, 0.05, edge);
    g.box(x, 1.37, 426.15, 0.04, 0.11, 0.025, iron);
  }
  rope(
    g,
    [
      [-3.19, 3.86, 426.09],
      [-2.4, 3.59, 426.126],
      [-1.65, 3.46, 426.155],
      [-0.8, 3.48, 426.105],
      [0.66, 3.8, 426.16],
      [1.74, 3.89, 426.18],
    ],
    0.031,
    black,
  );
  splice(g);
}

function splice(g: G) {
  // An insulated return line kinks away from the fractured ceramic insulator.
  rope(
    g,
    [
      [2.35, 4.05, 426.14],
      [2.35, 2.57, 426.2],
      [2.47, 2.14, 426.17],
      [2.69, 1.84, 426.18],
      [2.58, 1.35, 426.22],
      [2.36, 0.97, 426.21],
      [2.34, 0.12, 426.16],
    ],
    0.106,
    black,
    9,
  );
  for (const y of [0.28, 0.72, 2.78, 3.55]) {
    g.box(2.35, y, 426.096, 0.41, 0.148, 0.23, iron);
    g.box(2.35, y, 426.25, 0.225, 0.115, 0.143, steel);
    g.box(2.35, y, 426.325, 0.12, 0.096, 0.012, copper);
  }
  g.box(1.8, 3.65, 426.08, 0.86, 0.71, 0.33, black);
  g.box(1.8, 3.68, 426.25, 0.78, 0.51, 0.03, iron);
  for (let i = 0; i < 6; i++) g.box(1.5 + i * 0.12, 3.68, 426.28, 0.067, 0.368, 0.04, enamel, 0, 0, -0.29);
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? 0.777 : 1.98,
      root = sign < 0 ? 0.044 : 3.41;
    const ring = (a: number, b: number, r: number, col: string) =>
      g.rod([1.8, a, 426.214], [1.8, b, 426.214], r, col, 12);
    ring(root, end, 0.138, black);
    ring(root - sign * 0.034, root - sign * 0.208, 0.203, iron);
    ring(root - sign * 0.084, root - sign * 0.146, 0.21, enamel);
    ring(end + sign * 0.04, end + sign * 0.38, 0.158, copper);
    for (let i = 0; i < 5; i++) {
      const y = end + sign * (0.104 + i * 0.052);
      ring(y, y + sign * 0.026, 0.19, '#ac9b83');
    }
    ring(end, end + sign * 0.082, 0.184, iron);
    ring(end, end - sign * 0.033, 0.141, '#cb7740');
    ring(end - sign * 0.028, end - sign * 0.062, 0.091, amber);
    for (const side of [-1, 1]) {
      const x = 1.8 + side * 0.128;
      g.tri([x - 0.027, end, 426.305], [x + 0.027, end, 426.305], [x + side * 0.15, end - sign * 0.18, 426.35], steel);
      rope(
        g,
        [
          [x, end, 426.24],
          [x + side * 0.075, end - sign * 0.134, 426.299],
          [x + side * 0.21, end - sign * 0.22, 426.232],
          [x + side * 0.247, end - sign * 0.33, 426.185],
        ],
        0.019,
        copper,
        5,
        0.43,
      );
    }
  }
  for (const y of [2.5, 3.12]) ringClamp(g, y);
}

function ringClamp(g: G, y: number) {
  g.rod([1.8, y - 0.08, 426.214], [1.8, y + 0.08, 426.214], 0.166, enamel, 12);
  g.box(1.8, y, 426.38, 0.11, 0.086, 0.03, dark);
  g.box(1.8, y, 426.398, 0.06, 0.018, 0.012, steel);
}

// The painted floor recess stays after the strip lights go out.
function shelter(g: G, active: boolean, t: number, steady: boolean) {
  const x = -1.75,
    z = 430;
  g.cache('wake/shelter', () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        g.box(x + a * 0.516, 0.018, z + b * 0.801, 0.31, 0.017, 0.079, steel);
        g.box(x + a * 0.636, 0.018, z + b * 0.56, 0.07, 0.017, 0.409, steel);
        g.box(x + a * 0.637, 0.019, z + b * 0.224, 0.069, 0.019, 0.11, dark);
      }
    g.box(x, 0.015, z, 0.18, 0.012, 0.662, edge);
    g.box(x, 0.015, z, 0.65, 0.012, 0.183, edge);
  });
  if (!active) return;
  const pulse = steady ? 0.77 : 0.76 + 0.21 * sin(t * 4.2);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      g.box(x + a * 0.51, 0.03, z + b * 0.801, 0.32, 0.01, 0.051, cyan);
      g.box(x + a * 0.636, 0.03, z + b * 0.587, 0.046, 0.01, 0.39, cyan);
      g.glow(x + a * 0.608, 0.053, z + b * 0.773, 0.77, cyan, pulse * 0.51);
      for (let i = 0; i < 2; i++) {
        const start = 0.386 + i * 0.178;
        g.quad(
          [x + a * 0.21, 0.029, z + b * start],
          [x, 0.029, z + b * (start - 0.11)],
          [x, 0.029, z + b * (start - 0.05)],
          [x + a * 0.21, 0.029, z + b * (start + 0.06)],
          tint(cyan, pulse),
        );
      }
    }
  g.box(x, 0.036, z, 0.112, 0.011, 0.473, cyan);
  g.box(x, 0.036, z, 0.471, 0.011, 0.118, cyan);
  g.glow(x, 0.088, z, 1.67, cyan, 0.34 * pulse);
}

// During the last half-second the current tracks along the metal fasteners.
// Grow each branch from the splice, using the phase clock even if a frame drops.
function surge(g: G, amount: number, steady: boolean) {
  const trace = (points: Point[]) => {
    const steps = amount * (points.length - 1);
    for (let i = 0; i < steps; i++) {
      const a = points[i]!,
        b = mix(a, points[i + 1]!, Math.min(1, steps - i));
      g.rod(a, b, 0.012, hot, 4);
      if (i % 2 === 1) g.glow(...b, 0.425, amber, steady ? 0.17 : 0.35);
      if (i + 1 >= steps) g.glow(...b, 0.75, amber, steady ? 0.24 : 0.72);
    }
  };
  trace([
    [1.8, 1.28, 426.33],
    [1.42, 1.37, 426.27],
    [1.26, 1.28, 426.172],
    [1.03, 1.43, 426.151],
    [0.8, 1.38, 426.14],
    [0.6, 1.48, 426.154],
    [0.39, 1.37, 426.155],
    [-0.09, 1.37, 426.16],
    [-0.27, 1.58, 426.126],
    [-0.21, 1.79, 426.142],
    [-0.39, 1.86, 426.15],
    [-0.47, 2, 426.156],
  ]);
  trace([
    [1.81, 1.29, 426.33],
    [1.61, 1.63, 426.328],
    [1.56, 1.93, 426.255],
    [1.84, 2, 426.395],
    [2.12, 2.145, 426.244],
    [2.42, 2.13, 426.34],
    [2.48, 2.32, 426.301],
    [2.71, 2.4, 426.153],
    [2.74, 2.62, 426.15],
    [3.08, 2.69, 426.157],
    [3.25, 2.76, 426.306],
  ]);
}

// A fractured power line swings under its own weight. The forked arc seeks the
// lower winding, brightening the room in sympathy with the live contact.
function live(g: G, t: number, charge: number, steady: boolean) {
  const kick = steady ? 0 : max(0, sin(t * 5.27 + 0.28 * sin(t * 15))) ** 8,
    x = 1.77 + 0.112 * sin(t * 3.3) + 0.041 * sin(t * 8.7) + kick * 0.071,
    tip: P3 = [x, 1.575 + 0.034 * sin(t * 6) + kick * 0.038, 426.32],
    sink: P3 = [1.8, 0.834, 426.282];
  rope(
    g,
    [[1.8, 1.947, 426.216], [1.806, 1.79, 426.24], mix([1.8, 1.79, 426.264], tip, 0.64), tip],
    0.058,
    black,
    7,
    0.78,
  );
  for (const a of [-1, 0, 1]) {
    const p: P3 = [x + 0.073 * a, tip[1] - 0.092 + 0.025 * a, 426.353];
    g.rod([x + 0.024 * a, tip[1] + 0.022, 426.32], p, 0.014, amber);
    g.rod(p, [x + 0.095 * a, 1.34 + 0.039 * a, 426.309], 0.012, '#ad552f');
    g.rod([1.8 + 0.04 * a, 0.818, 426.258], [1.8 + 0.08 * a, 1.02 + 0.025 * a, 426.313], 0.02, copper);
  }
  if (charge > 0) surge(g, charge, steady);
  const flash = steady ? 0.55 : 0.35 + 0.51 * kick + 0.094 * sin(t * 17) + charge * 0.48;
  const rand = seed(17498 + (steady ? 0 : floor(t * 16)) * 21553);
  const bolt = (a: Point, b: Point, r: number, n: number) => {
    const path: P3[] = [];
    for (let j = 0; j <= n; j++) {
      const p = mix(a, b, j / n);
      if (j !== 0 && j !== n) {
        p[0] += (rand() - 0.5) * 0.246;
        p[2] += (rand() - 0.5) * 0.117;
      }
      path.push(p);
    }
    rope(g, path, r, hot, 4, 0.47);
    for (let j = 2; j < n; j += 3) g.glow(...path[j]!, 0.4, amber, flash);
  };
  bolt(tip, sink, 0.016 + flash * 0.014, 11);
  if (kick > 0.2 || charge > 0.18) bolt(tip, [2.555, 1.388, 426.269], 0.011, 7);
  g.glow(...tip, 1.053, amber, flash);
  g.glow(...sink, 0.851, amber, 0.56 * flash);
  g.glow(x, 1.2, 426.35, 0.613, hot, 0.39 * flash);
  g.glow(1.8, 0.055, 426.572, 1.75, '#ff8339', 0.37 * flash);
  g.light(1.79, 1.28, 426.775, amber, 0.414 + 0.677 * flash, 4.1);
  const spray = seed(714);
  for (let i = 0; i < (steady ? 10 : 28); i++) {
    const u = (t * (1.2 + spray() * 0.75) + spray()) % 1,
      dx = spray() * 2 - 1,
      dz = 0.13 + spray() * 0.77,
      vy = 0.2 + spray() * 2.66;
    const p = (a: number): P3 => [1.8 + dx * a, 0.87 + vy * a - 4.93 * a * a, 426.33 + dz * a];
    if (p(u + 0.038)[1] < 0.04) continue;
    g.rod(p(u), p(u + 0.024), 0.007, tint(warm, 1.18 - u * 0.49), 3);
    if (i % 3 === 0) g.glow(...p(u), 0.164, amber, 0.53);
  }
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.51 + i / 6) % 1,
      w = 0.144 + 0.538 * sin(Math.PI * u);
    g.sprite(wisp(0), 2 + 0.68 * u + 0.085 * sin(i + t * 4), 1.073 + u * 1.3, 426.386 + u * 0.236, w, w * 0.813);
  }
}

export function drawConduit(g: G, run: Pick<Run, 'rescue' | 'step' | 't'>, steady: boolean): void {
  if (g.cam.z < 406 || g.cam.z > 440) return;
  const r = run.rescue,
    phase = r?.phase;
  const gone =
    phase === 'aid' || phase === 'revive' || phase === 'loss' || phase === 'done' || (!phase && run.step === 'breach');
  // Search without the rescue state is a drill or practice run with no
  // collision gate. Never trap it behind the story bulkhead.
  if (!phase && !['eyes', 'radio', 'wake', 'history', 'create', 'descent', 'breach'].includes(run.step)) return;
  if (!gone && g.cam.z < 426.52) return;
  const elapsed = r?.phase === 'blast' ? r.age - 0.52 : gone ? Infinity : -Infinity;
  g.cache('wake/conduit-frame', () => frame(g));
  shelter(g, phase === 'carry' || phase === 'lower', run.t, steady);
  for (const s of [-1, 1]) {
    const signal = steady ? 0.42 : 0.28 + 0.37 * max(0, sin(run.t * 4.3)) ** 4;
    g.glow(s * 3.28, 2.77, 426.304, 1.7, '#ff6838', signal);
  }
  if (elapsed >= 0) {
    drawRupture(g, run.t, elapsed, steady);
  } else {
    g.cache('wake/conduit-plates', () => pressureWall(g));
    live(g, run.t, max(0, 1 + elapsed / 0.52), steady);
  }
}
