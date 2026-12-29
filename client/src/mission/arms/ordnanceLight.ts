// A key above the left shoulder. The packed sheet keeps a material and a 16-step
// palette at each pixel. Work in the gun kit's 192-wide camera, before recoil.
// The cropped rotor and drum cels use exactly the same coordinates as their seats.
import type { HeavyGun } from '../../rules/ordnance.ts';
import type { OrdnanceArt, Place } from './ordnanceArt.ts';

/** Material codes in the ordnance sheet. */
export const MADE = {
  steel: 0,
  plate: 1,
  amber: 3,
  rubber: 4,
  hot: 6,
  dial: 7,
  brass: 8,
  gauge: 10,
  skin: 11,
} as const;

// Grazing light across the Gatling's round shroud, broken by the lip of its counter.
function gatling(x: number, y: number, level: number, brace: boolean) {
  const v = y - (brace ? 9 : 0);
  const u = x + (brace ? 4 : 0);
  if (v < 81) {
    if (level >= 12 && y > 68) return y < 72 || y > 76 ? 11 : level;
    if (level === 8 && y < 76) return 10;
    return level;
  }
  if (v === 82 && u >= 126 && u < 139) return u < 130 ? 14 : 11;
  if (v < 90 && u > 124) return level;
  if (v === 92 && u >= 128 && u < 142) return u < 135 ? 4 : 6;
  if (level >= 12) return u > 143 ? 11 : level;
  if (v >= 101 && level === 2 && u > 135) {
    if (v === 102 && u >= 139 && u < 146) return 6;
    if (v >= 103 && v <= 106 && u + v < 248) return 4;
  }
  if (level < 6 || v > 107) return level;
  const roll = u - Math.floor((v - 82) / 2);
  if (roll < 113) return level;
  if (roll <= 115) return 6;
  if (roll === 116 && v >= 85 && v <= 92) return v < 89 ? 14 : 12;
  if (roll <= 118) return 11;
  if (roll <= 122) return 9;
  if (roll <= 127) return 7;
  if (roll <= 131) return 8;
  return level;
}

// A short return from the gauge bezel, then the raised block and its shadow.
function torch(x: number, y: number, level: number, brace: boolean) {
  const u = x + (brace ? 6 : 0);
  const v = y - (brace ? 12 : 0);
  if (v >= 88 && u >= 127) {
    if (v === 95) return u < 137 ? 14 : u < 146 ? 12 : 10;
    if (v === 96) return u < 140 ? 11 : 8;
    if (v === 97) return 2;
    if (v > 97 && level === 2 && u + v < 238) return 4;
    if (v <= 94 && level >= 8) {
      const face = u - v;
      return face < 40 ? 8 : face < 44 ? 11 : face < 49 ? 9 : 7;
    }
  }
  if (y < 74 || level < 4) return level;
  const edge = x - y + (brace ? 11 : 0);
  if (edge > 43 && y < (brace ? 88 : 82)) return Math.min(level, 5);
  if (edge >= 39 && edge <= 41 && y <= (brace ? 97 : 87)) {
    if (edge === 40 && level >= 8) return y % 12 < 5 ? 14 : 12;
    return edge === 39 ? 9 : 6;
  }
  if (level >= 10 && edge < 16 && y > 88) return edge < 11 ? 8 : 11;
  return level;
}

// The Lobber has a broad sloped cover behind its drum. The raised sight stands
// on a separate crosspiece when aimed. Leave the ladder window wholly clear.
function lobber(x: number, y: number, level: number, aimed: boolean) {
  if (aimed) {
    if (y === 84) return x < 81 ? 12 : x < 88 ? 14 : x < 101 ? 11 : 9;
    if (y === 85 && x > 75 && x < 116) return 5;
    if (y > 85 && y < 98 && level >= 6) {
      const face = x + y;
      return face < 176 ? 11 : face < 185 ? 9 : face < 198 ? 7 : 5;
    }
    if (y >= 100 && x > 102 && level === 10) return x - y < 5 ? 11 : 8;
    return level;
  }
  if (x < 128) {
    if (level >= 10 && x <= 112 && y > 78) return x + y < 193 ? 12 : 9;
    return level;
  }
  const across = x - y;
  if (y >= 80 && y <= 106 && across === 42 && level >= 8) return y < 90 || y > 98 ? 11 : 14;
  if (y >= 80 && across >= 43 && level >= 6) {
    if (y <= 85 && x < 140) return level - 3;
    if (level >= 12) return y >= 96 && x > 157 ? 11 : level;
    if (across < 46) return 11;
    if (across < 50) return 9;
    if (across < 58) return 7;
    return 8;
  }
  if (across < 40 && y >= 91 && level === 8) return across > 34 ? 7 : 5;
  return level;
}

const metal = { Gatling: gatling, Flamethrower: torch, Lobber: lobber };

function step(gun: HeavyGun, aimed: boolean, x: number, y: number, packed: number) {
  const material = packed >> 4;
  const level = packed & 15;
  if (level < 2) return packed;
  let shade = level;
  if (material === MADE.steel || material === MADE.plate) {
    shade = metal[gun](x, y, level, aimed);
  } else if (material === MADE.brass) {
    // A bright upper-left arc on the dial. Live rounds have a gauge and are excluded below.
    if (gun === 'Flamethrower' && y < (aimed ? 85 : 79)) {
      const u = x - (aimed ? 123 : 128),
        v = y - (aimed ? 76 : 72);
      if (u < 0 && v < 0 && level >= 6) shade = u - v < 2 ? 13 : 10;
      else if (u + v > 3) shade = Math.max(2, level - 2);
    } else if (level >= 8 && level <= 12) shade += x < 133 ? 1 : -1;
  } else if (material === MADE.rubber && level >= 4) {
    // The handle and hose have a broad reflection, never a polished edge.
    shade = Math.min(8, level + (x < 130 ? 1 : -1));
  }
  return (material << 4) | shade;
}

/** Decode just the held cels. No per-frame relighting pass, no second copy of
 *  the reloads. Gauge and exposure bytes stay on the original sheet. */
export function prepareOrdnanceLight({
  pixels,
  page: [width, height],
  guns,
}: Pick<OrdnanceArt, 'pixels' | 'page' | 'guns'>) {
  const plane = width * height;
  const lit = new Map<Place, Uint8Array>();
  for (const gun of Object.keys(guns) as HeavyGun[]) {
    for (const cels of Object.values(guns[gun].cels)) {
      for (const [view, place] of Object.entries(cels)) {
        if (view.startsWith('load')) continue;
        const aimed = view === 'aim' || view.startsWith('brace');
        const [ax, ay, w, h, left, top] = place;
        const tile = new Uint8Array(w * h);
        for (let j = 0; j < h; j++) {
          let at = (ay + j) * width + ax;
          for (let i = 0; i < w; i++, at++) {
            const packed = pixels[at]!;
            tile[j * w + i] = pixels[at + plane] ? packed : step(gun, aimed, left + i, top + j, packed);
          }
        }
        lit.set(place, tile);
      }
    }
  }
  return lit;
}
