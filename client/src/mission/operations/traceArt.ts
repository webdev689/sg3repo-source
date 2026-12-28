// The marks underfoot, cut from one sheet. Every tread, stain and chip in a square shares one texture and batch.
import { tendril } from '../field/infection.ts';
import { hubs } from '../field/pantherDrive.ts';
import type { Crater } from '../../rules/ordnance.ts';
import type { G, Point } from '../render/g.ts';
import { burntFloor } from '../scene/char.ts';
import { floorStamp, hashFloat } from '../scene/smoke.ts';
import { lattice, shining } from './siteKit.ts';
import type { Province } from './provinces.ts';

export type Remnant = 'lattice' | 'blood' | 'scorch' | 'rubble';
export type Axle = { x: number; z: number; c: number; s: number };
export interface Trace {
  from?: Axle;
  to?: Axle;
  kind: Remnant | 'boots' | 'tyres';
  x: number;
  z: number;
  yaw: number;
  radius: number;
  at: number;
  side: number;
  ceiling: number;
  /** What it fell from or was cut by, for a correction to take back. */
  of?: Crater | 'part';
}
type Floor = (x: number, z: number, ceiling: number) => number;
type Climate = Province['climate'];
export const track = hubs[3][1];
export const axle = hubs[3][2];

const soils = [
  ['#546c89', '#839ab4', '#cad7e3'],
  ['#261c19', '#46342a', '#7d6450'],
  ['#242329', '#403b40', '#756860'],
] as const;

function sheet() {
  return floorStamp('bootAndTread', 192, 192, (b) => {
    // In each impression the shadow of the lip falls toward the toe. Light catches on the displaced soil.
    for (const [j, [dark, base, light]] of soils.entries()) {
      const top = j * 64;
      for (let i = 0; i < 64; i++)
        for (let n = 0; n < 64; n++) {
          const x = (n - 31.5) / 31,
            y = (i - 31.5) / 31;
          const grit = hashFloat(i * 64 + n);
          const heel = y > 0.31;
          const width = heel ? 0.66 : 0.76 - 0.28 * Math.max(0, y + 0.14);
          const edge = heel
            ? (x / width) ** 4 + ((y - 0.62) / 0.303) ** 4
            : ((x + y * 0.12) / width) ** 4 + ((y + 0.34) / 0.58) ** 4;
          if (edge < 1.26 + grit * 0.29) {
            const lug = (i + Math.floor(Math.abs(x) * 5)) % 7;
            if (edge < 1 || grit > 0.45) {
              b.fillStyle = edge > 1 ? light : edge > 0.79 || lug < 2 ? dark : base;
              b.fillRect(n, top + i, 1, 1);
            }
          }
          // Eight broken chevrons per tyre section. Split the shoulder blocks and interrupt the centre rib.
          const rib = (i + Math.floor(7 * Math.abs(x))) % 8;
          if (Math.abs(x) > 0.83 + grit * 0.15 || grit < 0.065) continue;
          if (Math.abs(x) > 0.76) b.fillStyle = grit > 0.53 ? light : base;
          else if (Math.abs(x) < 0.055 || Math.abs(Math.abs(x) - 0.43) < 0.065) b.fillStyle = dark;
          else if (rib < 4) b.fillStyle = rib === 0 ? dark : base;
          else continue;
          b.fillRect(64 + n, top + i, 1, 1);
        }
    }
    b.drawImage(burntFloor(30, 1, true), 132, 4);
    for (let i = 0; i < 780; i++) {
      const a = i * 2.39996,
        r = hashFloat(i) ** 1.8 * (24 + 5 * Math.sin(6 * a));
      const x = Math.floor(159 + r * Math.cos(a)),
        z = Math.floor(95 + r * Math.sin(a));
      b.fillStyle = i % 3 ? '#38151b' : '#521924';
      b.fillRect(x, z, r < 10 ? 3 : 2, i % 2 ? 1 : 2);
    }
    for (let i = 0; i < 156; i++) {
      const a = i * 2.39996,
        r = hashFloat(i + 935) * 26;
      const x = Math.floor(159 + r * Math.cos(a)),
        z = Math.floor(159 + r * Math.sin(a));
      const size = (i % 4) + 1;
      b.fillStyle = '#302625';
      b.fillRect(x - 1, z, size + 1, size);
      b.fillStyle = i % 3 ? '#76645a' : '#564649';
      b.fillRect(x, z - 1, size, size - 1);
      b.fillStyle = '#ac9980';
      b.fillRect(x, z - 1, size, 1);
    }
  });
}

export function growth(at: number, time: number) {
  return Math.min(5, Math.max(0, Math.floor((time - at) / 12)));
}

/** Rootlets spread only from infected ruins. Creep a few sections at a time without rebuilding a mesh every frame. */
function creep(g: G, mark: Trace, floor: Floor, time: number) {
  const { x, z, radius, yaw, ceiling } = mark;
  const pen = lattice(g),
    age = growth(mark.at, time);
  for (let branch = 0; branch < 6; branch++) {
    const path: Point[] = [];
    const angle = yaw + branch * 2.4;
    for (let i = 0; i <= 3 + age; i++) {
      const a = angle + Math.sin(angle * 9 + i * 1.23) * 0.13;
      const r = radius * (0.085 + 0.04 * hashFloat(angle)) * i;
      const u = x + r * Math.cos(a),
        v = z + r * Math.sin(a);
      const h = floor(u, v, ceiling);
      path.push([u, h + 0.05, v]);
      if (i !== 0 && (i + branch) % 4 === 0) {
        const top: Point = [u + 0.11 * Math.cos(a), h + 0.18 + hashFloat(a) * 0.22, v + 0.11 * Math.sin(a)];
        pen.rod(path[i]!, top, 0.054, '#61182c', 4);
        g.rod(top, [top[0], top[1] + 0.055, top[2]], 0.025, shining(0xff6846), 3);
      }
    }
    tendril(pen, path, 0.095, ['#381323', '#581526', '#862336', '#230e17']);
  }
}

export function traceArt(g: G, mark: Trace, climate: Climate, floor: Floor, time: number) {
  const { x, z, yaw, radius, side, kind, ceiling } = mark;
  if (kind === 'lattice') return creep(g, mark, floor, time);
  const soil = climate === 'snow' ? 0 : climate === 'ash' ? 2 : 1;
  const boot = kind === 'boots',
    tyre = kind === 'tyres';
  const col = boot ? 0 : tyre ? 1 : 2;
  const row = boot || tyre ? soil : kind === 'scorch' ? 0 : kind === 'blood' ? 1 : 2;
  const w = boot ? 0.205 : tyre ? 0.46 : radius * 2;
  const d = boot ? 0.36 : tyre ? 2 * radius + 0.015 : 2 * radius;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const parts = Math.max(1, Math.ceil(w / 0.55));
  const rows = Math.ceil(d / 0.55);
  const image = sheet();
  function strip(offset: number) {
    const line = (j: number) => {
      const f = j / rows;
      const v = d * (f - 0.5);
      const points: Point[] = [];
      for (let i = 0; i <= parts; i++) {
        const u = w * (i / parts - 0.5) + offset;
        const { from, to } = mark;
        const px = from && to ? (1 - f) * (from.x + from.c * u) + f * (to.x + to.c * u) : x + u * c - v * s,
          pz = from && to ? (1 - f) * (from.z + from.s * u) + f * (to.z + to.s * u) : z + u * s + v * c;
        points.push([px, floor(px, pz, ceiling) + (boot ? 0.013 : tyre ? 0.018 : 0.025), pz]);
      }
      return points;
    };
    let up = line(0);
    for (let j = 0; j < rows; j++) {
      const down = line(j + 1);
      const u = (i: number) => (col + (boot && side < 0 ? 1 - i / parts : i / parts)) / 3;
      const v = (j: number) => (row + j / rows) / 3;
      for (let i = 0; i < parts; i++)
        g.tile(image, up[i]!, up[i + 1]!, down[i + 1]!, down[i]!, [u(i), v(j), u(i + 1), v(j + 1)]);
      up = down;
    }
  }
  if (!tyre) return strip(0);
  strip(-track);
  strip(track);
}
