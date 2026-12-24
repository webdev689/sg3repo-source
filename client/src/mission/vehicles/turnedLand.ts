// What stands on a stretch of road once the Axis has passed over it: fans of red crystal, cords and ribs of flesh
// grown over the paving, and the plants it keeps.
import type { RoadState } from '../../rules/vehicles.ts';
import { cos, flora, floor, max, pick, R, rand, sin, species, tau, vein, type V } from '../field/kit.ts';
import { marrow, scab, tendril } from '../field/infection.ts';
import { crystal } from '../field/terrain.ts';
import { FINISH } from '../render/geometry.ts';
import type { G } from '../render/g.ts';
import { roadX, roadY } from './road.ts';
import { chance, landHeight } from './roadLand.ts';
import type { Wave } from './roadTiles.ts';

const TILE = 40;
const lit = (rgb: number) => (FINISH.light << 24) | rgb;

/** A rib of flesh from one side of the road to the other, or broken off before it gets there. */
function rib(g: G, road: RoadState, z: number, high: number, whole: boolean) {
  const middle = roadX(road, z),
    y = roadY(road, z);
  const wide = R(9, 15),
    lean = R(-4, 4);
  const arc = (k: number): V => [
    middle - wide * cos(k * Math.PI),
    y - 1 + high * sin(k * Math.PI) ** 0.8,
    z + lean * sin(k * Math.PI),
  ];
  const reach = whole ? 1 : R(0.36, 0.62);
  const line = Array.from({ length: 9 }, (_, i) => arc((i / 8) * reach));
  tendril(g, line, R(0.7, 1.15), scab);
  tendril(
    g,
    line.map(([a, b, c]): V => [a + 0.3, b + 0.45, c - 0.4]),
    0.24,
    marrow,
  );
  for (let i = 2; i < 8; i += 2) {
    const [a, b, c] = line[i]!;
    crystal(g, a, b - 0.2, c, R(1.2, 3.4), 0.24, R(-1.4, 1.4), R(-1.4, 1.4), i === 4);
  }
  // Strands hang where it was pulled thin.
  if (whole)
    for (let i = 3; i < 6; i++) {
      const [a, b, c] = line[i]!;
      tendril(
        g,
        [
          [a, b, c],
          [a + R(-0.4, 0.4), b - high * 0.24, c],
          [a + R(-0.8, 0.8), b - high * R(0.3, 0.55), c],
        ],
        0.13,
        marrow,
      );
    }
}

/** A fan of crystal, its foot wrapped in flesh. */
export function outburst(g: G, x: number, y: number, z: number, h: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = rand() * tau,
      tilt = R(0.12, 0.5) * h * (i ? 1 : 0.2);
    crystal(
      g,
      x + cos(a) * h * 0.16,
      y - 0.4,
      z + sin(a) * h * 0.16,
      h * (i ? R(0.4, 0.84) : 1),
      h * R(0.06, 0.11),
      cos(a) * tilt,
      sin(a) * tilt,
      i < 3,
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = rand() * tau,
      far = h * R(0.4, 0.9);
    tendril(
      g,
      [
        [x, y + h * 0.16, z],
        [x + cos(a) * far * 0.5, y + h * 0.12, z + sin(a) * far * 0.5],
        [x + cos(a) * far, y - 0.2, z + sin(a) * far],
      ],
      h * 0.045,
      i ? scab : marrow,
    );
  }
}

/** One tile of road, its near end at -index × 40, after the wave. */
export function overgrow(g: G, road: RoadState, index: number, spared?: Wave['spared']) {
  const z0 = -index * TILE;
  const clear = (x: number, z: number, room: number) =>
    !spared || Math.hypot(x - spared[0], z - spared[1]) > spared[2] + room;
  const at = (u: number, z: number): V => {
    const x = roadX(road, z) + u;
    return [x, landHeight(road, x, z), z];
  };
  // The paving, lifted into slabs with light under them.
  for (let i = 0; i < 9; i++) {
    const z = z0 - TILE * rand(),
      [x, y] = at(R(-6.5, 6.5), z);
    if (!clear(x, z, 2)) continue;
    g.box(
      x,
      y + 0.05,
      z,
      R(1.4, 3.1),
      0.3,
      R(1.6, 3.6),
      pick(['#3b3334', '#443739', '#352c2f']),
      R(0, 3),
      R(-0.2, 0.2),
      R(-0.24, 0.24),
    );
    if (i % 3 === 0) g.box(x + R(-1, 1), y + 0.03, z, R(0.05, 0.12), 0.05, R(1.6, 4), lit(0xf0463c), R(0, 3));
  }
  // Veins over the whole width of it.
  for (let i = 0; i < 6; i++) {
    let u = R(-30, 30),
      z = z0 - TILE * rand(),
      way = rand() * tau;
    const line: V[] = [];
    for (let j = 0; j < 6; j++) {
      const [x, y] = at(u, z);
      line.push([x, y + 0.08, z]);
      way += R(-0.7, 0.7);
      u += cos(way) * 4.6;
      z += sin(way) * 4.6;
    }
    const thick = R(0.14, 0.46);
    if (line.every(([x, , z]) => clear(x, z, 1))) tendril(g, line, thick, i % 3 ? scab : marrow);
  }
  for (let i = 0; i < 8; i++) {
    const s = rand() < 0.5 ? -1 : 1,
      [x, y, z] = at(s * (4 + 62 * rand() ** 1.5), z0 - TILE * rand());
    const [h, n] = [R(1.1, 5.4), 4 + floor(rand() * 3)];
    if (clear(x, z, 0.4 * h)) outburst(g, x, y, z, h, n);
  }
  for (let i = 0; i < 3; i++) {
    const s = i % 2 ? -1 : 1,
      [x, y, z] = at(s * R(36, 120), z0 - TILE * rand());
    outburst(g, x, y - 1, z, R(9, 24), 5);
  }
  // Out to the ridges it stands as high as towers.
  for (let i = 0; i < 3; i++) {
    const s = i % 2 ? 1 : -1,
      [x, y, z] = at(s * R(150, 380), z0 - TILE * rand());
    outburst(g, x, y - 4, z, R(30, 92), 4);
  }
  if (chance(index, 101) < 0.52 && clear(roadX(road, z0 - 20), z0 - 20, 8))
    rib(g, road, z0 - 20, R(7, 12), chance(index, 102) < 0.55);
  for (let i = 0; i < 5; i++) {
    const [x, y, z] = at((i % 2 ? 1 : -1) * R(8, 34), z0 - TILE * rand());
    g.rod([x, y - 0.2, z], [x + R(-0.2, 0.2), y + R(0.5, 1.4), z], 0.3, vein[3]!, 6);
    g.box(x, y + 1.1, z, 0.24, 0.24, 0.24, lit(0xffb27a), R(0, 3), R(0, 1));
  }
  const first = max(
    0,
    species.findIndex(({ id }) => id.startsWith('axis')),
  );
  if (flora.length)
    for (let i = 0; i < 26; i++) {
      const [x, y, z] = at((rand() < 0.5 ? -1 : 1) * (5 + 62 * rand() ** 1.7), z0 - TILE * rand());
      const kind = first + floor(rand() * 4),
        plant = species[kind]!,
        h = plant.meters * R(0.7, 1.5);
      g.sprite(flora[kind]!, x, y - 0.06, z, (h * plant.rect[2]) / plant.rect[3], h, undefined, true);
    }
}
