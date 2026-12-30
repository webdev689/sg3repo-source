// Local coordinates match the SG3 service yard, with +z at the road and y=0 on the pad.
import { cos, sin, tau, vein } from '../field/kit.ts';
import { crystal } from '../field/terrain.ts';
import type { Point, Colour } from '../render/g.ts';
import {
  bone,
  coal,
  frame,
  glazed,
  lamp,
  lattice,
  orange,
  rust,
  steel,
  trim,
  yellow,
  type SiteKit,
} from './siteKit.ts';
import type { Cleared } from './clearance.ts';
import type { Terrain } from './provinces.ts';

export const sides = [-1, 1] as const;
export const asphalt = 0x424344;
export const char = 0x292528;
export const glass = glazed(0x23373b);

export function colony(kit: SiteKit, terrain: Terrain, cleared?: Cleared) {
  const { box, tri, quad, bar, rnd, drum } = kit;
  const palettes: Record<Terrain, readonly [number, number, number]> = {
    spore: [0x547060, 0xbd7240, 0xc0b393],
    ocean: [0x387776, 0xe79950, 0x99ac9d],
    frost: [0x66809c, 0xee6c39, 0xbecfd1],
    cinder: [0x883f2a, 0xe5ad52, 0x8a7968],
    desert: [0xb68150, 0x439698, 0xcfb689],
    crystal: [0x65495b, 0xb75e40, 0x99928a],
    storm: [0x4a5f7e, 0xe2b13c, 0xa3adba],
  };
  const [paint, accent, wallTint] = palettes[terrain];
  const local = lattice({ quad, tri, rod: bar });
  // A town, a lot and even a single deck may each turn or mirror the local frame.
  const blocked = (x: number, z: number, toX: number, toZ: number, radius: number) => {
    if (!cleared) return false;
    const [u, , v] = kit.p(x, 0, z),
      [endX, , endZ] = kit.p(toX, 0, toZ);
    return cleared(u, v, { x: endX, z: endZ, radius });
  };
  function breach(x: number, z: number, size: number, amount: number) {
    for (let i = 0; i < amount; i++) {
      const a = (i * tau) / amount,
        scale = i === 0 ? 1 : 0.22 + rnd() * 0.61;
      const u = cos(a) * size * 0.18 * Number(i > 0),
        v = sin(a) * size * 0.18 * Number(i > 0);
      const radius = size * scale * (0.079 + rnd() * 0.057),
        dx = u * 1.55 - size * 0.095,
        dz = v * 1.4,
        hidden = blocked(x + u, z + v, x + u + dx, z + v + dz, radius);
      crystal(hidden ? undefined : local, x + u, 0, z + v, scale * size, radius, dx, dz, i < 4);
      if (i % 3 === 1) {
        let prev: Point = [x, 0.12, z];
        let cut = hidden;
        for (let j = 1; j <= 4; j++) {
          const p: Point = [x + u * j * 0.66, 0.09 + rnd() * 0.21, z + v * j * 0.66 + rnd() * 0.35];
          const width = (5 - j) * 0.09;
          cut ||= blocked(prev[0], prev[2], p[0], p[2], width);
          if (!cut) bar(prev, p, width, vein[(i % 4) + 1]!, 3);
          prev = p;
        }
      }
    }
  }
  function rubble(x: number, z: number, rx: number, rz: number, n: number, scale = 1) {
    for (let i = 0; i < n; i++) {
      const a = tau * rnd(),
        r = Math.sqrt(rnd());
      const u = x + rx * r * cos(a),
        v = z + rz * r * sin(a),
        sz = scale * (0.16 + 0.84 * rnd()) * (1.25 - r * 0.74);
      box(
        u,
        sz * 0.075,
        v,
        sz * (0.7 + 1.55 * rnd()),
        sz * (0.25 + rnd() * 0.35),
        sz * (0.38 + rnd() * 0.67),
        [steel, char, rust, trim, wallTint, coal][i % 6]!,
        a,
        rnd() * 0.85 - 0.46,
        rnd() * 0.75 - 0.35,
      );
    }
  }
  function stain(x: number, z: number, rx: number, rz: number, col: Colour, level = 0.032) {
    const ring = (i: number): Point => [
      x + cos((i * tau) / 13) * rx * (0.72 + 0.34 * rnd()),
      level,
      z + sin((i * tau) / 13) * rz * (0.7 + 0.34 * rnd()),
    ];
    const a = ring(0);
    let last = a;
    for (let j = 1; j <= 13; j++) {
      const next = j === 13 ? a : ring(j);
      tri([x, level, z], last, next, col);
      last = next;
    }
  }
  function light(x: number, z: number, h = 6.7, failed = false) {
    drum(x, z, -0.2, h, 0.135, frame, 5);
    drum(x, z, -0.1, 0.65, 0.33, steel, 6);
    const u = x - Math.sign(x) * 1.35;
    bar([x, h - 0.7, z], [u, h, z], 0.13, frame);
    box(u, h, z, 1.31, 0.29, 0.58, coal);
    box(u, h - 0.16, z, 1.18, 0.11, 0.48, failed ? rust : lamp);
    box(x, 1.46, z, 0.32, 0.23, 0.32, accent);
  }
  function fence(x: number, z: number, n: number, damaged = false) {
    for (let i = 0; i <= n; i++) {
      const u = x + i * 3;
      box(u, 1.04, z, 0.18, 2.26, 0.18, steel);
      box(u, 2.08, z, 0.21, 0.22, 0.19, yellow);
      if (i === n || (damaged && i === 1)) continue;
      for (const y of [0.24, 1.16, 1.94]) box(u + 1.5, y, z, 3, 0.095, 0.12, frame);
      if (i % 3 === 1) bar([u, 0.25, z], [u + 3, 1.94, z], 0.054, steel, 3);
    }
  }
  function tank(x: number, z: number, h: number, r: number) {
    drum(x, z, -0.1, 0.5, r + 0.22, frame);
    kit.skin(x, z, 0.5, h, r, r, wallTint, trim);
    drum(x, z, h - 0.24, h + 0.25, r + 0.09, frame);
    drum(x, z, h + 0.2, h + 0.29, r * 0.87, steel);
    drum(x, z, h + 0.24, h + 0.53, r * 0.23, coal);
    for (const y of [1, h * 0.69, h * 0.78]) drum(x, z, y, y + 0.18, r + 0.06, paint);
    for (const s of sides)
      bar([x + 0.48 * s, 0.06, z + r + 0.14], [x + 0.48 * s, h + 0.42, z + r + 0.14], 0.067, frame);
    for (let y = 0.29; y < h; y += 0.48) box(x, y, z + r + 0.14, 1, 0.063, 0.085, bone);
  }
  function awning(x: number, y: number, z: number, w: number, d: number, col: Colour) {
    for (const s of sides) {
      bar([x + s * w * 0.47, 0, z + d - 0.1], [x + s * w * 0.47, y - 0.48, z + d - 0.1], 0.11, steel);
      bar([x + s * w * 0.47, y - 1.37, z + d - 0.1], [x + s * w * 0.47, y - 0.26, z + d * 0.54], 0.065, frame);
    }
    box(x, y - 0.24, z + d / 2, w, 0.15, Math.hypot(d, 0.48), col, 0, Math.atan2(0.48, d));
    box(x, y - 0.65, z + d, w + 0.09, 0.31, 0.09, frame);
    for (let i = -3; i <= 3; i++)
      box(x + i * w * 0.135, y - 0.64, z + d + 0.063, w * 0.066, 0.21, 0.065, i % 2 ? col : bone);
  }
  function caseLine(x: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const u = x + i * 1.71;
      kit.crate(u, z, i % 3 ? steel : orange);
      if (rnd() < 0.45) kit.crate(u, z, paint, 0.97);
    }
  }
  return {
    ...kit,
    terrain,
    cleared,
    paint,
    accent,
    wallTint,
    breach,
    rubble,
    stain,
    light,
    fence,
    tank,
    awning,
    caseLine,
  };
}
export type Colony = ReturnType<typeof colony>;
