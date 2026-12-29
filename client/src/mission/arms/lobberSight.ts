// The low ladder is only nine texels wide on the ordnance sheet. Its rungs
// bake into one dark block. Resolve the two hooks, pins, bead and range
// housing on the same half-pixel grid as the rest of the weapon.
import { LENS, MADE, type OrdnanceArt, type Port } from './ordnanceArt.ts';
import type { Stand } from './ordnanceHeld.ts';

const { sin, cos, round } = Math;

// From guns/lobber/solid.glsl and the two projections retained by
// tools/guns/ordnance.cjs. The near intersection is the range glass.
const tip = 0.636,
  back = tip - 0.0881,
  distance2 = 0.006 ** 2 + 0.0379 ** 2 + back ** 2;
function registration({ mouth, glass, deep, roll }: Port) {
  const [mx, my] = mouth,
    [gx, gy] = glass!;
  const a = (mx - 96) / LENS,
    b = (54 - my) / LENS,
    c = (gx - 96) / LENS,
    d = (54 - gy) / LENS;
  const v = c * c + d * d + 1,
    dot = (a * c + b * d + 1) * deep;
  const z = (dot - Math.sqrt(Math.max(0, dot * dot - v * (deep * deep * (a * a + b * b + 1) - distance2)))) / v;
  const cs = cos(roll),
    sn = sin(roll);
  function project(x: number, y: number, depth: number) {
    const t = (tip - depth) / back,
      at = deep * (1 - t) + z * t,
      mix = (z * t) / at;
    const across = x - 0.006 * t,
      high = y - 0.0379 * t;
    return [
      mx + (gx - mx) * mix + ((across * cs - high * sn) * LENS) / at,
      my + (gy - my) * mix - ((high * cs + across * sn) * LENS) / at,
    ] as const;
  }
  // The base of the low ladder and the front bead in the gun kit, in metres.
  const [hx, hy] = project(0.005, 0.035, 0.25);
  const [fx, fy] = project(0, 0.046, 0.59);
  return { hx, hy, fx, fy, cs, sn };
}
type Registration = ReturnType<typeof registration>;
const cache = new WeakMap<readonly number[], Registration>();
export function carrySight(port: Port) {
  if (!port.glass || port.ladder) return;
  let points = cache.get(port.glass);
  if (!points) {
    points = registration(port);
    cache.set(port.glass, points);
  }
  return points;
}

// Skip the old uprights before applying the weapon's opacity so both
// the room and muzzle flash can be seen through the open sight.
export function coversRung(p: Registration, x: number, y: number) {
  const a = x + 0.5 - p.hx,
    b = y + 0.5 - p.hy;
  if (Math.abs(a) > 13 || Math.abs(b) > 13) return false;
  const v = a * p.sn + b * p.cs;
  return v < -1.5 && v > -12 && Math.abs(a * p.cs - b * p.sn) < 5;
}

// Each cell is one half-pixel. Hex digits use the moving steel palette.
// A dot is transparent. The hooks and two short rungs flank clear air.
const ladder = [
  '.0000000...........0000000.',
  '0cdfedc0...........0ddcbb80',
  '0eb98760...........09987650',
  '0d880000...........00007740',
  '0d850................0b7330',
  '0d850................0a7330',
  '0c840................097330',
  '0c840................097330',
  '0b740................097330',
  '0b74000............00097330',
  '0b74baa............aa997330',
  '0a74000............00096230',
  '0a740................096230',
  '0a740................096230',
  '0a740................086230',
  '0a740................086230',
  '0a74000............00086230',
  '0a74999............99886230',
  '0974000............00085230',
  '09630................085230',
  '09630................085230',
  '096300000000000000000075230',
  '0963feddddddcbbbbbaaaa75230',
  '000088888887777776666660000',
  '0aa600000000000000000078840',
  '0aa606654444444444433078840',
  '088604443333333333332066640',
  '000000000000000000000000000',
];
const bead = [
  '..00000..',
  '.0cccb00.',
  '.0tttn20.',
  '.0tttn20.',
  '.0nnnm10.',
  '.0095300.',
  '..08410..',
  '..08410..',
  '.0d86300.',
  '0ca882210',
];
const housing = [
  '...00000000000000000000000000000...',
  '..0acdffffffffedccccbbbbbb99998800.',
  '.0cafcaaaaaaa9888888877777666666400',
  '0cc90000000000000000000000000000030',
  '0ca60qqqqqqqqqqqqqqqqqqqqqqqqqq0030',
  '0a860pppppppppppppppppppppppppp0030',
  '0a760oooooooooooooooooooooooooo0030',
  '0a760oooooooooooooooooooooooooo0030',
  '0a760oooooooooooooooooooooooooo0030',
  '09750oooooooooooooooooooooooooo0030',
  '09750oooooooooooooooooooooooooo0030',
  '09750oooooooooooooooooooooooooo0030',
  '09750oooooooooooooooooooooooooo0030',
  '08640oooooooooooooooooooooooooo0030',
  '08640oooooooooooooooooooooooooo0030',
  '08640oooooooooooooooooooooooooo0030',
  '07640rrrrrrrrrrrrrrrrrrrrrrrrrr0030',
  '07640rrrrrrrrrrrrrrrrrrrrrrrrrr0030',
  '06530000000000000000000000000000030',
  '04432222222222222222222222222222220',
  '.032200000000000000000000000000000.',
  '..0000000000000000000000000000000..',
];
// The original sight has a cyan bead above the bore. Keep the dial dark
// through the exchange so the barrel or background cannot show through it.
const accents: Readonly<Record<string, readonly [number, number, number]>> = {
  m: [22, 98, 115],
  n: [60, 191, 190],
  t: [143, 255, 236],
  o: [13, 27, 31],
  p: [20, 40, 45],
  q: [26, 48, 56],
  r: [9, 20, 25],
};
const colours = new WeakMap<OrdnanceArt, Uint32Array>();
function pens(art: OrdnanceArt) {
  let table = colours.get(art);
  if (table) return table;
  table = new Uint32Array(128);
  const steel = art.ramp[MADE.steel]!;
  for (const id of '0123456789abcdefmntopqr') {
    const [r, g, b] = accents[id] ?? steel[parseInt(id, 16)]!;
    table[id.charCodeAt(0)] = 0xff000000 | (b << 16) | (g << 8) | r;
  }
  colours.set(art, table);
  return table;
}

export function finishCarrySight(data: Uint8ClampedArray, stride: number, pad: number, at: Stand, art: OrdnanceArt) {
  const m = carrySight(at.port);
  if (!m) return;
  const { hx, hy, fx, fy, cs, sn } = m;
  const ink = pens(art),
    dst = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const ox = (at.dx + pad) * 2,
    oy = at.dy * 2;
  function stamp(
    draw: string[],
    x: number,
    y: number,
    u: number,
    v: number,
    radius: number,
    c: number,
    s: number,
    pass = false,
  ) {
    const top = round(y * 2) + oy,
      left = round(x * 2) + ox;
    for (let j = -radius; j <= radius; j++) {
      if (top + j < 0 || (top + j) * stride >= dst.length) continue;
      const row = (top + j) * stride + left;
      for (let i = -radius; i <= radius; i++) {
        const line = draw[round(i * s + j * c) + v];
        if (!line) continue;
        const code = line.charCodeAt(round(i * c - j * s) + u);
        if (pass && i >= -9 && i < 9 && j >= -6 && j < 6) continue;
        const col = ink[code];
        if (!col || left + i < 0 || left + i >= stride) continue;
        dst[row + i] = col;
      }
    }
  }
  stamp(bead, fx, fy, 4, 2, 9, cs, sn);
  stamp(ladder, hx, hy, 13, 24, 28, cs, sn);
  const [gx, gy] = at.port.glass!;
  // A live numeral is seven by five source pixels at most. Keep that
  // aperture open to the original board, including its one-pixel margin.
  const live = at.reload === undefined;
  const upright = live || at.view === 'load39';
  stamp(
    housing,
    upright ? round(gx) + 0.5 : gx,
    upright ? round(gy) + 0.5 : gy,
    17,
    11,
    22,
    upright ? 1 : cs,
    upright ? 0 : sn,
    live,
  );
}
