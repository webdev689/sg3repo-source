// A key above the left shoulder. The packed sheet keeps a material and a 16-step
// palette at each pixel. Work in the gun kit's 192-wide camera, before recoil.
// The cropped rotor and drum cels use exactly the same coordinates as their seats.
import type { HeavyGun } from '../../rules/ordnance.ts';
import type { OrdnanceArt, Place, Port } from './ordnanceArt.ts';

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
    if (v === 95) return u === 134 || u === 142 ? 11 : u < 137 ? 14 : u < 146 ? 12 : 10;
    if (v === 96 && (u === 132 || u === 133 || u === 138)) return 12;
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
    // Two ribs on the frame below the ladder, to the right of the drum.
    if (y >= 97 && x > 102 && level >= 10) {
      const ridge = x - Math.floor((y - 97) / 2);
      if (ridge === 113 || ridge === 119) return y < 102 || y === 105 ? 14 : 11;
      if (ridge === 114 || ridge === 120) return 11;
      if (level === 10) return ridge < 110 ? 9 : 7;
    }
    return level;
  }
  if (x < 128) {
    if (level >= 10 && x <= 112 && y > 78) return x + y < 193 ? 12 : 9;
    return level;
  }
  const across = x - y;
  if (y >= 80 && across >= 42 && level >= 6) {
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

// Endpoints of the left shoulder relative to two marks carried by every cel.
// Work in the kit's pixels, from the muzzle to the counter, dial or sight.
const shoulders = {
  Gatling: [-3, -2, -11, 10],
  Flamethrower: [-3, -2, -2, 16],
  Lobber: [2, -3, 1, 10],
} as const;

function shoulder(gun: HeavyGun, port?: Port) {
  const mark = port?.dial ?? port?.glass;
  if (!port || !mark || port.ladder) return;
  const [fx, fy, bx, by] = shoulders[gun];
  const c = Math.cos(port.roll),
    s = Math.sin(port.roll);
  const x0 = port.mouth[0] + c * fx + s * fy,
    y0 = port.mouth[1] - s * fx + c * fy;
  const dx = mark[0] + c * bx + s * by - x0,
    dy = mark[1] - s * bx + c * by - y0;
  const length = Math.hypot(dx, dy);
  if (!length) return;
  return (x: number, y: number, packed: number) => {
    const shade = packed & 15;
    if (packed >> 4 > MADE.plate || shade < 5) return packed;
    const along = ((x - x0) * dx + (y - y0) * dy) / (length * length);
    const across = ((x - x0) * dy - (y - y0) * dx) / length;
    return (packed & 0xf0) | bevel(along, across, shade);
  };
}

// The broad cool side rolls into a warm edge. Break its bright core into
// short runs where the fittings interrupt it, widening towards the eye.
function bevel(along: number, across: number, shade: number) {
  if (along < 0.25 || across > 12) return shade;
  const v = across / (0.55 + 0.45 * along);
  if (along < 0.54) {
    if (shade >= 10 && v > -1 && v < 1.5) return along < 0.36 ? 14 : 12;
    return shade;
  }
  const catchLight =
    (along > 0.64 && along < 0.78) ||
    (along > 0.91 && along < 1.18) ||
    (along > 1.24 && along < 1.32) ||
    (along > 1.57 && along < 1.78);
  if (v > -1.9 && v < 2.8) {
    if (v > -0.7 && v < 0.7) return catchLight ? 14 : 12;
    if (v < 0) return catchLight ? 12 : 10;
    return v < (catchLight ? 2.1 : 1.2) ? 11 : 9;
  }
  if (shade >= 12) return shade;
  if (v > 0) return v < (catchLight ? 5 : 7) ? 7 : Math.min(9, shade);
  // A little sky on the lower return, below the inset hazard plates.
  if (v < -10) {
    if (v > -17 && v < -15 && along > 0.8 && along < 1.42) return catchLight ? 11 : 8;
    return Math.min(v < -17 ? 6 : 8, shade);
  }
  if (v < -7 && catchLight) return v < -9 ? 10 : 8;
  return v > (catchLight ? -4 : -3) ? 7 : 5;
}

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

// A loose tank or drum can cross the receiver as the gun rolls. Follow each
// moving surface's baked tones and edges instead of stamping the resting
// counter, bezel or ladder coordinates onto a different part.
function movingStep(packed: number, above: number, left: number) {
  const material = packed >> 4;
  const level = packed & 15;
  if (
    level < 2 ||
    (material !== MADE.steel && material !== MADE.plate && material !== MADE.brass && material !== MADE.rubber)
  )
    return packed;
  if (material === MADE.rubber) return level < 4 ? packed : (material << 4) | Math.min(8, level + 1);
  // Only a connected run can catch a polished lip or cast a short shadow.
  const edge = above === packed ? left : left === packed ? above : packed;
  const relief = edge >> 4 === material ? level - (edge & 15) : 0;
  let shade = level;
  if (relief >= 4 && level >= 6) shade = Math.min(14, level + 2);
  else if (relief <= -4) shade = Math.max(2, level - 2);
  else if (level >= 10 && level <= 12) shade++;
  else if (level >= 6 && level <= 8) shade--;
  return (material << 4) | shade;
}

/** Prepare one material plane per pose at decode. Two poses can use the same
 * source rectangle with different marks. Gauge and exposure stay on the sheet. */
export function prepareOrdnanceLight({
  pixels,
  page: [width, height],
  guns,
}: Pick<OrdnanceArt, 'pixels' | 'page' | 'guns'>) {
  const plane = width * height;
  const lit = new Map<Place, Uint8Array>();
  for (const gun of Object.keys(guns) as HeavyGun[]) {
    const { ports } = guns[gun];
    for (const cels of Object.values(guns[gun].cels)) {
      for (const [view, place] of Object.entries(cels)) {
        const aimed = view === 'aim' || view.startsWith('brace');
        const [ax, ay, w, h, left, top] = place;
        // The last picture is already back in the ready camera. Give its steel
        // exactly the same highlights before the animation clock hands back.
        const port = ports?.[view],
          rest = ports?.ready;
        const moved =
          view.startsWith('load') &&
          (!port ||
            !rest ||
            port.roll !== rest.roll ||
            port.deep !== rest.deep ||
            port.mouth[0] !== rest.mouth[0] ||
            port.mouth[1] !== rest.mouth[1]);
        const edge = shoulder(gun, port ?? ports?.[aimed ? 'aim' : 'ready']);
        const tile = new Uint8Array(w * h);
        for (let j = 0; j < h; j++) {
          let at = (ay + j) * width + ax;
          for (let i = 0; i < w; i++, at++) {
            const packed = pixels[at]!;
            if (pixels[at + plane]) {
              tile[j * w + i] = packed;
              continue;
            }
            const shade = moved
              ? movingStep(packed, j ? pixels[at - width]! : 255, i ? pixels[at - 1]! : 255)
              : step(gun, aimed, left + i, top + j, packed);
            tile[j * w + i] = edge ? edge(left + i, top + j, shade) : shade;
          }
        }
        lit.set(place, tile);
      }
    }
  }
  return lit;
}
