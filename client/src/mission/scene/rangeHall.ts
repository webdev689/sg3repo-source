// The Foundry's target lane, opened out into a second bay for the crew.
// Keel Yard supplies its steel, anti-slip deck and rails. Scale, lighting and
// the carrier tracks stay in world space when the shooter raises the sights.
import { newCanvas, paper, wrapMap } from '../keel/ink.ts';
import { coated } from '../keel/interior.ts';
import { drawLettering } from '../keel/pixels.ts';
import { createYard } from '../keel/yard.ts';
import { norm } from '../ordnance/kit.ts';
import type { G, Picture, Point } from '../render/g.ts';
import type { RangePlate } from './rangeTargets.ts';

const dark = '#111921';
const steel = '#3b525b';
const edge = '#72818a';
const amber = '#ea9d50';
const lamp = '#bde3eb';
// The five-metre crew target stays to port of the widest playing angle.
// Keeping this bay short also puts its plate ahead of the first port post.
export const crewLane = { x: -5.8, z: -4.8, depth: 9.8 } as const;
export const crewTrim = '#66b7aa';
const depth = 30;
const widths = [-7.5, 5.5] as const;
const ribs = [5, 10, 15, 20, 25] as const;

// Same dimensions for painting the angled grates and resolving stray rounds.
const baffle = { rows: 5, bottom: 0.33, pitch: 0.74, height: 0.75, near: 29.42, far: 29.71 };
const trough = { x: -1, y: 0.19, z: -29.53, w: 12.8, h: 0.38, d: 0.9 };

export function rangeStop(eye: number, yaw: number, pitch: number) {
  if (Math.cos(yaw) <= 0) return;
  const dx = Math.tan(yaw),
    dy = Math.tan(pitch) / Math.cos(yaw);
  let t = depth;
  let face: Point = [0, 0, 1];
  const test = (distance: number, normal: Point) => {
    if (distance > 0 && distance < t) {
      face = normal;
      t = distance;
    }
  };
  test((5 - eye) / dy, [0, -1, 0]);
  test(-eye / dy, [0, 1, 0]);
  for (const x of widths) test(x / dx, [-Math.sign(x), 0, 0]);
  const lip = -trough.z - trough.d / 2;
  if (eye + dy * lip < trough.h && Math.abs(lip * dx - trough.x) < trough.w / 2) test(lip, [0, 0, 1]);
  const top = (trough.h - eye) / dy;
  if (top >= lip && top < lip + trough.d && Math.abs(top * dx - trough.x) < trough.w / 2) test(top, [0, 1, 0]);
  const slope = (baffle.far - baffle.near) / baffle.height;
  for (let i = 0; i < baffle.rows; i++) {
    const bottom = baffle.bottom + i * baffle.pitch;
    const at = (baffle.near + slope * (eye - bottom)) / (1 - slope * dy);
    if (at >= baffle.near && at <= baffle.far) test(at, norm([0, slope, 1]));
  }
  return { at: [dx * t, eye + dy * t, -t] as Point, face };
}

function plates(g: G, coat: number) {
  const yard = createYard({ seed: 9627 });
  const tile = (id: string, surface?: string) => {
    const { w, h, base } = yard.tile(id);
    return wrapMap(surface ? coated(base, w, surface, coat) : base, w, h);
  };
  const deck = tile('deck', 'floor'),
    wall = tile('wall', 'wall'),
    rail = tile('rail'),
    grate = tile('grate', 'grate');
  for (let z = -depth; z <= 0; z += 5) {
    for (let i = 0; i < 3; i++) {
      const x = widths[0] + i * 4.5;
      const right = Math.min(x + 4.5, widths[1]);
      g.tile(deck, [x, 0, z], [right, 0, z], [right, 0, z + 5], [x, 0, z + 5]);
      g.tile(wall, [x, 5, z], [right, 5, z], [right, 5, z + 5], [x, 5, z + 5]);
      if (z === 0 || z === -depth) {
        const end = z || 5;
        g.tile(wall, [x, 5, end], [right, 5, end], [right, 0, end], [x, 0, end]);
      }
    }
    for (const x of widths) {
      g.tile(wall, [x, 5, z], [x, 5, z + 5], [x, 0, z + 5], [x, 0, z]);
      for (const y of [0.84, 3.6]) {
        const lip = x - Math.sign(x) * 0.029;
        g.tile(rail, [lip, y, z], [lip, y, z + 5], [lip, y - 0.23, z + 5], [lip, y - 0.23, z], [0, 0, 1, 0.25]);
      }
    }
  }
  // A baffled catch wall, angled down into a collection trough.
  for (const x of [-5.875, -2.625, 0.625, 3.875]) {
    for (let i = 0; i < baffle.rows; i++) {
      const y = baffle.bottom + i * baffle.pitch;
      g.tile(
        grate,
        [x - 1.625, y + baffle.height, -baffle.far],
        [x + 1.625, y + baffle.height, -baffle.far],
        [x + 1.625, y, -baffle.near],
        [x - 1.625, y, -baffle.near],
      );
      g.box(x, y, -29.415, 3.25, 0.048, 0.06, steel);
    }
  }
  g.box(trough.x, trough.y, trough.z, trough.w, trough.h, trough.d, dark);
  for (const side of [-1, 1]) {
    // Recessed floor tracks below the corresponding ceiling carriers.
    for (const x of [side * 1.55, side * 3.59]) {
      g.box(x, 0.012, -15.5, 0.176, 0.024, 28, dark);
      for (const offset of [-0.067, 0.067]) g.box(x + offset, 0.027, -15.5, 0.022, 0.03, 28, edge);
      g.box(x, 4.19, -14.5, 0.14, 0.15, 30, steel);
      g.box(x, 4.12, -14.5, 0.24, 0.044, 30, edge);
      // Captive roof mounts above the sliding track. The carrier shoes
      // run on the lower lip, clear of the crossbeams and work lights.
      for (const n of ribs) g.box(x, 4.34, -n - 0.416, 0.32, 0.18, 0.223, dark);
      g.box(x, 4.52, 0.48, 0.38, 0.96, 0.34, dark);
      g.box(x, 4.15, 0.3, 0.3, 0.087, 0.04, amber);
      // Angled stops at the home end of each return slot.
      g.box(x, 0.047, -1.62, 0.23, 0.086, 0.27, steel, 0, 0.12);
      g.box(x, 0.096, -1.65, 0.127, 0.024, 0.074, amber, 0, 0.12);
    }
    for (let z = -2; z > -29; z -= 1) {
      g.box(side * 3.99, 0.009, z, 0.048, 0.012, 0.48, '#c79154');
      if (z % 5 === 0) g.box(side * 3.76, 0.019, z, 0.7, 0.017, 0.086, amber);
    }
  }
  return rail;
}

function distancePlates() {
  const canvas = newCanvas(64, 16 * ribs.length);
  const ctx = paper(canvas);
  ctx.fillStyle = '#10212b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const [i, n] of ribs.entries()) {
    drawLettering(ctx, String(n).padStart(2, '0') + ' M', '#fff1ce', 5, i * 16 + 1, 54, 14, false);
  }
  return canvas;
}

/** Leave the entire controlled lane open above the rails. The first frame has
 *  no port post at eye level so the recruit is visible from the firing step. */
function structure(g: G) {
  const labels = distancePlates();
  for (const [i, n] of ribs.entries()) {
    const z = -n - 0.416;
    g.box(0, 4.68, z, 10.62, 0.63, 0.29, dark);
    g.box(0, 4.41, z + 0.17, 10.56, 0.097, 0.11, edge);
    for (const side of [-1, 1]) {
      const x = side * 4.89;
      g.box(x, 4.05, z, 0.37, 1.79, 0.5, steel);
      g.box(x - side * 0.29, 4.04, z, 0.27, 1.25, 0.41, steel, 0, 0, -side * 0.84);
      g.box(side * 2.35, 4.435, z, 2.46, 0.29, 0.59, dark);
      for (let j = 0; j < 3; j++) g.box(side * (1.59 + j * 0.76), 4.38, z + 0.28, 0.71, 0.108, 0.11, lamp);
      if (i > 0 || side > 0) {
        g.box(x, 1.74, z, 0.56, 3.48, 0.55, dark);
        g.box(x, 1.77, z + 0.212, 0.448, 3.51, 0.2, steel);
        g.box(x, 1.68, z + 0.308, 0.268, 3.05, 0.069, dark);
        g.box(x, 2.06, z + 0.35, 0.056, 1.1, 0.05, lamp);
        g.box(x, 0.88, z + 0.35, 0.056, 0.52, 0.05, amber);
        g.box(x, 0.302, z, 0.833, 0.605, 0.88, steel);
        g.box(x, 0.443, z + 0.445, 0.69, 0.093, 0.048, '#b8874b');
      }
      g.box(x, 3.02, z + 0.319, 1.16, 0.52, 0.183, edge);
      g.box(x, 3.32, z + 0.24, 1.18, 0.12, 0.43, dark);
      g.tile(
        labels,
        [x - 0.54, 3.23, z + 0.416],
        [x + 0.54, 3.23, z + 0.416],
        [x + 0.54, 2.81, z + 0.416],
        [x - 0.54, 2.81, z + 0.416],
        [0, i / ribs.length, 1, (i + 1) / ribs.length],
      );
    }
  }
  for (const x of [-7.24, 5.32]) {
    for (const y of [3.62, 3.87, 4.11]) g.rod([x, y, 5], [x, y, -30], 0.1, y === 3.87 ? '#92684a' : steel, 8);
    for (let z = 2; z > -29; z -= 4) g.box(x, 3.87, z, 0.29, 0.86, 0.16, dark);
  }
}

/** Each counter has a padded rest, two load lamps and a sloped tray for
 *  the spent cases. Its height leaves even the nearest low plate clear. */
function counter(g: G, rail: Picture, x: number, z: number) {
  g.box(x, 0.396, z, 2.08, 0.792, 0.44, steel);
  g.box(x, 0.765, z, 2.32, 0.208, 0.59, dark);
  g.box(x, 0.877, z, 2.2, 0.028, 0.45, '#45565b');
  g.tile(
    rail,
    [x - 1.09, 0.826, z + 0.3],
    [x + 1.09, 0.826, z + 0.3],
    [x + 1.09, 0.67, z + 0.3],
    [x - 1.09, 0.67, z + 0.3],
    [0, 0, 1, 0.25],
  );
  for (const s of [-1, 1]) {
    const px = x + s * 0.845;
    g.box(px, 0.43, z + 0.2, 0.118, 0.86, 0.21, dark);
    g.box(px, 0.938, z, 0.375, 0.096, 0.39, dark);
    g.box(px, 0.997, z, 0.31, 0.066, 0.296, steel, 0, 0.19);
    g.box(px, 1.02, z + 0.12, 0.232, 0.023, 0.049, '#70b6aa');
    // Grooved steel guides beside the padded centre rest.
    for (let i = 0; i < 6; i++) g.box(px, 1.059 - i * 0.006, z - 0.109 + i * 0.032, 0.256, 0.024, 0.015, dark, 0, 0.19);
    g.box(px - s * 0.214, 0.916, z, 0.032, 0.05, 0.409, '#b8874b');
    for (const t of [-1, 1])
      g.rod([px + s * 0.219, 0.883, z + t * 0.133], [px + s * 0.219, 0.902, z + t * 0.133], 0.026, edge, 6);
    g.box(x + s * 0.533, 0.912, z, 0.079, 0.05, 0.463, steel);
    g.box(x + s * 0.533, 0.941, z, 0.047, 0.012, 0.247, dark);
    g.box(px, 0.28, z + 0.19, 0.127, 0.047, 0.24, edge);
  }
  g.box(x, 0.897, z, 0.958, 0.028, 0.387, dark);
  for (let i = -3; i <= 3; i++) g.box(x, 0.912, z + i * 0.05, 0.923, 0.009, 0.016, '#243038');
  g.box(x, 0.44, z + 0.27, 1.23, 0.32, 0.17, dark, 0, 0.28);
  for (let i = -4; i <= 4; i++) g.box(x + i * 0.122, 0.43, z + 0.346, 0.04, 0.24, 0.041, steel, 0, 0.28);
}

// Air returns and tool lockers flank the firing stations. Keep their light
// below the aiming line and their faces clear of the port recruit.
function service(g: G) {
  for (const x of widths) {
    const side = -Math.sign(x);
    const z = -0.87;
    g.box(x + side * 0.14, 1.48, z, 0.28, 2.96, 2.44, dark);
    for (const s of [-1, 1]) {
      const center = z + s * 0.58;
      g.box(x + side * 0.28, 1.44, center, 0.12, 2.73, 1.113, steel);
      g.box(x + side * 0.343, 1.62, center, 0.04, 2.17, 0.92, dark);
      g.box(x + side * 0.378, 1.31, center, 0.045, 1.36, 0.87, '#2b3943');
      for (let i = 0; i < 5; i++) g.box(x + side * 0.36, 2.12 + 0.117 * i, center, 0.092, 0.052, 0.82, steel);
      g.box(x + side * 0.409, 1.38, center - s * 0.309, 0.102, 0.32, 0.095, edge);
      g.box(x + side * 0.35, 0.41, center, 0.063, 0.057, 0.53, amber);
    }
    const post = x < 0 ? -7.12 : 4.86;
    for (const y of [0.43, 3.62]) {
      g.box(post, y, -2.95, 0.66, 0.17, 0.87, steel);
      for (const sign of [-1, 1])
        g.rod([post + sign * 0.233, y, -2.58], [post + sign * 0.233, y, -2.48], 0.054, edge, 6);
    }
    for (let i = 0; i < 7; i++)
      g.box(-side * (1.42 + 0.306 * i), 0.008, -2.97, 0.136, 0.012, 0.251, '#a8743b', side * 0.49);
  }
}

function build(g: G, coat: number) {
  const rail = plates(g, coat);
  structure(g);
  service(g);
  counter(g, rail, 0, -1.13);
  const bay = crewLane.x;
  const counterZ = crewLane.z - 1.32;
  counter(g, rail, bay, counterZ);
  const badge = newCanvas(64, 12);
  const ctx = paper(badge);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 64, 12);
  drawLettering(ctx, '01 CREW', crewTrim, 4, 1, 56, 10, false);
  const front = counterZ + 0.306;
  g.tile(
    badge,
    [bay - 0.58, 0.87, front],
    [bay + 0.58, 0.87, front],
    [bay + 0.58, 0.65, front],
    [bay - 0.58, 0.65, front],
  );
  // The two independent lanes have their own backstops. The crew's low
  // divider starts beyond the recruit so their stance stays visible.
  g.box(-4.42, 0.375, -17.79, 0.145, 0.75, 23.4, dark);
  g.box(-4.42, 0.76, -17.79, 0.17, 0.045, 23.4, edge);
  for (let i = 0; i < 7; i++) {
    const z = -6.1 - i * 3.33;
    g.tile(
      rail,
      [-4.343, 0.707, z],
      [-4.343, 0.707, z - 3.33],
      [-4.343, 0.55, z - 3.33],
      [-4.343, 0.55, z],
      [0, 0, 1, 0.25],
    );
    g.box(-4.409, 0.352, z, 0.19, 0.705, 0.114, steel);
  }
  // A separate strip light follows the crew counter, beyond the beam.
  g.box(crewLane.x, 3.64, crewLane.z - 0.48, 2.12, 0.248, 0.39, dark);
  for (const s of [-1, 1]) {
    g.box(crewLane.x + s * 0.8, 4.3, crewLane.z - 0.48, 0.084, 1.4, 0.11, steel);
    g.box(crewLane.x + s * 0.453, 3.569, crewLane.z - 0.372, 0.875, 0.113, 0.19, lamp);
    g.box(crewLane.x + s * 0.958, 3.635, crewLane.z - 0.486, 0.094, 0.267, 0.439, crewTrim);
  }
  g.box(bay, 4.108, -crewLane.depth - 0.06, 2.14, 0.08, 0.173, crewTrim);
  for (const side of [-1, 1]) {
    g.box(bay + side * 0.9, 4.552, -crewLane.depth - 0.06, 0.13, 0.896, 0.158, dark);
    g.box(bay + side * 1.06, 1.81, -crewLane.depth - 1.14, 0.17, 3.62, 0.18, dark);
    g.box(bay + side * 1.06, 1.61, -crewLane.depth - 1.04, 0.056, 1.27, 0.03, crewTrim);
  }
  g.box(bay, 1.81, -crewLane.depth - 1.33, 2.4, 3.62, 0.24, dark);
  for (let j = 0; j < 9; j++) g.box(bay, 0.22 + j * 0.385, -crewLane.depth - 1.16, 2, 0.297, 0.13, steel, 0, -0.19);
  for (const side of [-1, 1]) {
    // Front struts sit well outside both firing cones.
    const x = side < 0 ? -7.12 : 4.86;
    g.box(x, 2.5, -2.95, 0.52, 5, 0.74, dark);
    g.box(x, 2.44, -2.55, 0.32, 4.22, 0.155, steel);
    g.box(x, 2.48, -2.464, 0.086, 1.57, 0.045, lamp);
    g.box(x, 1.15, -2.464, 0.086, 0.56, 0.045, amber);
  }
}

export function drawRangeHall(g: G, interior = 0, targets: readonly Pick<RangePlate, 'depth'>[] = []) {
  // One static batch per renderer. A refit replaces it instead of accumulating old finishes.
  g.cache('vessel-firing-range', () => build(g, interior), String(interior));
  // A triplet of plates moves on one cross slide. Drop only that slide when
  // the game parks the row. The roof, colour and fixed rails stay cached.
  for (let i = 0; i < targets.length; i++) {
    const { depth } = targets[i]!;
    if (targets.findIndex((mark) => mark.depth === depth) !== i) continue;
    const z = -depth - 0.06;
    g.box(0, 4.108, z, 7.88, 0.08, 0.173, steel);
    for (const x of [-3.59, 3.59]) g.box(x, 4.127, z, 0.293, 0.195, 0.304, dark);
  }
  g.glow(crewLane.x, 3.5, crewLane.z - 0.23, 1.23, '#93d1cd', 0.14);
  for (const n of ribs) {
    for (const x of [-2.35, 2.35]) g.glow(x, 4.36, -n, 1.47, '#82bccf', 0.14);
  }
}
