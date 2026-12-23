// The belt outside a city's walls: a patrol track, posts to stop vehicles in front of each gate, lights on masts and a
// broken fence. It follows the wall's own bays, so it turns every corner the wall turns.
import { cos, sin } from '../field/kit.ts';
import { sides, type Colony } from './colony.ts';
import type { City } from './cityPlan.ts';
import { tone } from './ecology.ts';
import { hash, type Level } from './facades.ts';
import type { WallPart } from './ramparts.ts';
import { bone, coal, frame, lamp, rust, steel, yellow } from './siteKit.ts';
import type { Terrain } from './provinces.ts';

/** The ground that patrols have worn bare. */
const soils: Record<Terrain, number> = {
  spore: 0x5d4e3b,
  ocean: 0x5d4e3b,
  frost: 0x7d8486,
  desert: 0x8d6643,
  cinder: 0x4a3a33,
  crystal: 0x4d3b45,
  storm: 0x43464f,
};
/** Metres out from the wall's middle. All of it lies on the level apron. */
const out = { track: 9.5, mast: 14.5, rows: [19, 23], fence: 29 } as const;

/** Each post that bars the ground on either side of a gate road, in the city's frame. */
export function posts(city: City): { x: number; z: number; yaw: number; gate: number }[] {
  return city.gates.flatMap((g, k) =>
    out.rows.flatMap((v, row) =>
      sides.flatMap((s) =>
        Array.from({ length: 15 }, (_, i) => {
          const u = s * (13 + row * 2 + i * 4.1);
          return {
            x: g.x + u * cos(g.yaw) - v * sin(g.yaw),
            z: g.z + u * sin(g.yaw) + v * cos(g.yaw),
            yaw: g.yaw,
            gate: k,
            n: i,
          };
        }).filter(({ n }) => hash(city.seed, 300 + k, row * 2 + (s > 0 ? 1 : 0), n) > 0.1),
      ),
    ),
  );
}

/** A blunt pyramid of concrete, knee high at the foot and a metre and a quarter tall. */
export function drawPosts(c: Colony, city: City, gate: number, level: Level): void {
  for (const [i, { x, z, yaw, gate: own }] of posts(city).entries()) {
    if (own !== gate) continue;
    const lean = (hash(city.seed, 310, i) - 0.5) * 0.24;
    const col = tone(0x85837b, 0x4b4642, 0.4 * hash(city.seed, 311, i));
    c.box(x, 0.14, z, 1.9, 0.34, 1.9, tone(col, 0x2b2a29, 0.3), yaw);
    if (level === 2) continue;
    c.skin(x, z, 0.3, 1.25, 1.1, 0.4, col, tone(col, 0x2b2a29, 0.24), 4);
    c.box(x + lean * 0.4, 1.27, z, 0.56, 0.06, 0.56, i % 5 ? bone : yellow, yaw + 0.785);
  }
}

/** What stands outside one run of the wall. */
export function fringe(c: Colony, city: City, run: readonly WallPart[], level: Level): void {
  const { box, bar, quad } = c;
  const soil = soils[c.terrain];
  for (const p of run) {
    if (p.id.includes('gate')) continue;
    const u = cos(p.yaw),
      w = sin(p.yaw),
      half = p.w / 2,
      roll = (k: number) => hash(city.seed, 320 + k, p.x | 0, p.z | 0);
    const at = (a: number, y: number, v: number): [number, number, number] => [
      p.x + a * u - v * w,
      y,
      p.z + a * w + v * u,
    ];
    // Outside a corner the belt is longer than the wall, so each bay's share of it opens out to meet the next.
    const reach = half * 1.02 + 0.3;
    quad(
      at(-reach, 0.05, out.track - 2.1),
      at(reach, 0.05, out.track - 2.1),
      at(reach, 0.05, out.track + 2.1),
      at(-reach, 0.05, out.track + 2.1),
      soil,
    );
    for (const s of sides)
      quad(
        at(-reach, 0.058, out.track + s * 1.05 - 0.36),
        at(reach, 0.058, out.track + s * 1.05 - 0.36),
        at(reach, 0.058, out.track + s * 1.05 + 0.36),
        at(-reach, 0.058, out.track + s * 1.05 + 0.36),
        tone(soil, 0x1f1c1a, 0.3 + 0.1 * roll(1)),
      );
    if (level === 2) continue;
    // Spoil has slid against the foot of the wall.
    if (roll(2) < 0.6)
      for (let i = 0; i < (level ? 3 : 7); i++) {
        const size = 0.5 + 1.1 * hash(city.seed, 330, i, p.x | 0);
        box(
          ...at(
            (hash(city.seed, 331, i, p.z | 0) - 0.5) * p.w,
            size * 0.2,
            2.6 + 1.8 * hash(city.seed, 332, i, p.x | 0),
          ),
          size * 1.6,
          size * 0.6,
          size,
          i % 3 ? tone(soil, 0x8a8078, 0.4) : 0x55504c,
          i * 1.7,
          0.3,
          0.2,
        );
      }
    if (p.fixed) {
      // A mast before each tower lights the track and the ground beyond it.
      const dead = roll(3) < 0.36;
      bar(at(0, 0, out.mast), at(0, 12.5, out.mast), 0.17, frame, 5);
      box(...at(0, 0.5, out.mast), 1.3, 1, 1.3, 0x5f6058, p.yaw);
      box(...at(0, 12.6, out.mast), 4.4, 0.3, 0.4, coal, p.yaw);
      for (const i of [-1.6, -0.55, 0.55, 1.6])
        box(...at(i, 12.4, out.mast + 0.4), 0.8, 0.56, 0.34, dead ? rust : lamp, p.yaw, 0.5);
    }
    if (roll(4) < 0.3) continue;
    const n = Math.max(2, Math.round(p.w / 3.2));
    for (let i = 0; i < n; i++) {
      const a = -half + (p.w * i) / n,
        lean = roll(5) < 0.25 ? 0.7 : 0;
      bar(at(a, 0, out.fence), at(a, 2.6, out.fence + lean), 0.07, steel, 3);
      if (level) continue;
      for (const y of [0.4, 1.4, 2.5]) {
        const k = lean * (y / 2.6);
        bar(at(a, y, out.fence + k), at(a + p.w / n, y, out.fence + k), 0.028, frame, 3);
      }
      if (i % 2) bar(at(a, 0.4, out.fence), at(a + p.w / n, 2.5, out.fence + lean), 0.02, frame, 3);
    }
  }
}
