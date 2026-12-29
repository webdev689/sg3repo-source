// Pixel lettering and painted enamel on the original High Market awnings.
// These are in-world decals in the scene atlas, sampled by the same nearest filter as the faction signs.
import { gradeInk } from '../platform/loot.ts';
import { counters, marketNames, type MarketId, type MarketItem } from '../platform/market.ts';
import { finish, marks } from '../platform/marketSigns.ts';
import type { City, Rect } from './raumData.ts';

export { finish, marks };

type Pen = OffscreenCanvasRenderingContext2D;

const capitals: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126],
  B: [127, 73, 73, 73, 54],
  C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 65, 62],
  E: [127, 73, 73, 73, 65],
  F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1],
  K: [127, 8, 20, 34, 65],
  L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127],
  N: [127, 6, 8, 48, 127],
  O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6],
  Q: [62, 65, 81, 33, 94],
  R: [127, 9, 25, 41, 70],
  S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1],
  U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31],
  W: [63, 64, 56, 64, 63],
  X: [99, 20, 8, 20, 99],
  Y: [3, 4, 120, 4, 3],
  Z: [97, 81, 73, 69, 67],
  ' ': [],
  '•': [0, 8, 28, 8, 0],
};

const cream = '#ffebc2';
const stockLabels = {
  black: 'WEAPONS • PARTS',
  convenience: 'KITS • COSMETICS',
  tailor: 'MATERIALS • TRADE',
};
function label(pen: Pen, text: string, x: number, y: number, scale: number, color: string, pitch = scale) {
  pen.fillStyle = color;
  const start = Math.floor(x - ((text.length * 6 - 1) * pitch) / 2);
  let position = 0;
  for (const glyph of text) {
    const columns = capitals[glyph] ?? [];
    for (let i = 0; i < columns.length; i++) {
      const left = start + (position + i) * pitch;
      for (let j = 0; j < 7; j++) if (columns[i]! & (1 << j)) pen.fillRect(left, y + j * scale, pitch, scale);
    }
    position += 6;
  }
}

function crest(pen: Pen, id: MarketId, x: number, y: number, color: string) {
  pen.fillStyle = color;
  for (const [row, bits] of marks[id].entries()) {
    for (let i = 0; i < 11; i++) if (bits & (1 << i)) pen.fillRect(x - 11 + i * 2, y - 11 + row * 2, 2, 2);
  }
}

function panel(ctx: Pen, region: Rect | undefined, paint: (w: number, h: number) => void) {
  if (!region) return;
  const [x, y, w, h] = region;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  paint(w, h);
  ctx.restore();
}

// The original decals are 216 × 40 on the lintel, 144 × 30 below the
// worktop and 224 × 128 behind the clerk. Draw at native texel centres.
function enamel(pen: Pen) {
  return (color: string, x: number, y: number, w = 1, h = 1) => {
    pen.fillStyle = color;
    pen.fillRect(x, y, w, h);
  };
}
type Paint = ReturnType<typeof enamel>;

function stripes(paint: Paint, left: number, top: number, count: number, height: number, color: string) {
  for (let i = 0; i < count; i++)
    for (let row = 0; row < height; row++) paint(color, left + i * 8 + ((height - row) >> 1), top + row, 4);
}

function star(paint: Paint, x: number, y: number, radius: number, color: string) {
  for (let row = -radius; row <= radius; row++) {
    const size = Math.floor((radius - Math.abs(row)) ** 2 / radius);
    paint(color, x - size, y + row, 2 * size + 1);
  }
}

function fascia(pen: Pen, id: MarketId) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish[id];
  const name = marketNames[id].toUpperCase();
  const stock = stockLabels[id];
  paint(base, 0, 0, 216, 40);
  switch (id) {
    case 'black':
      // A salvaged freight placard with an offset stencilled warning band.
      paint(mid, 2, 2, 212, 36);
      paint('#361e21', 6, 4, 204, 32);
      for (let y = 4; y < 36; y++) paint('#a23c27', 6, y, 16 + ((36 - y) >> 1));
      stripes(paint, 7, 5, 2, 30, base);
      stripes(paint, 179, 5, 2, 30, mid);
      paint(trim, 206, 4, 4, 32);
      paint(accent, 37, 25, 95, 10);
      label(pen, name, 109, 7, 2, cream);
      label(pen, stock, 84, 27, 1, base);
      for (let x = 137; x < 183; x += 3) paint(x % 2 ? trim : mid, x, 26, x % 4 ? 1 : 2, 8);
      break;
    case 'convenience':
      // Porcelain face with a recessed pharmacy cross.
      paint(mid, 0, 2, 216, 36);
      paint(trim, 0, 35, 216, 2);
      paint('#e1f4cf', 4, 4, 208, 20);
      paint(base, 5, 4, 37, 31);
      paint(cream, 7, 5, 32, 29);
      paint(mid, 19, 8, 8, 23);
      paint(mid, 11, 16, 24, 7);
      for (const x of [46, 208]) {
        paint(trim, x, 6, 2, 2);
        paint(trim, x, 20, 2, 2);
      }
      for (const x of [48, 187]) paint(accent, x, 29, 18, 1);
      label(pen, name.split(' ')[0]!, 126, 7, 2, mid);
      label(pen, stock, 126, 26, 1, cream);
      break;
    case 'tailor':
      paint(mid, 1, 1, 214, 38);
      paint('#3d223e', 6, 3, 204, 34);
      for (const y of [3, 36]) {
        paint(accent, 6, y, 204);
        for (let x = 8; x < 210; x += 5) paint(trim, x, y === 3 ? 5 : 34, 3);
      }
      for (const x of [25, 191]) {
        star(paint, x, 20, 12, trim);
        star(paint, x, 20, 8, accent);
        star(paint, x, 20, 3, cream);
        for (const y of [13, 26]) star(paint, x < 108 ? 43 : 173, y, 3, accent);
        paint(accent, x < 108 ? 37 : 162, 20, 17);
      }
      label(pen, name, 108, 8, 2, cream, 3);
      label(pen, stock, 108, 26, 1, accent);
      break;
  }
}

function plinth(pen: Pen, id: MarketId) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish[id];
  paint(base, 0, 0, 144, 30);
  switch (id) {
    case 'black':
      for (let x = 3; x < 143; x += 9) {
        paint(mid, x, 2, 6, 26);
        paint('#973c2c', x, 2, 1, 26);
      }
      for (const x of [4, 89]) {
        paint(base, x, 9, 51, 12);
        stripes(paint, x + 2, 11, 6, 8, accent);
      }
      paint(base, 56, 1, 32, 28);
      break;
    case 'convenience':
      for (let y = 2; y < 29; y += 9) for (let x = 1; x < 144; x += 9) paint(mid, x, y, 8, 8);
      for (const x of [4, 89]) {
        paint(accent, x, 15, 15, 2);
        paint(accent, x + 35, 15, 16, 2);
        const pulse = [0, -1, -3, -2, 0, 1, 0, -3, -6, -9, -6, -3, 0, 3, 6, 4, 2, 0, 0, 0];
        for (const [i, offset] of pulse.entries()) paint(accent, x + 15 + i, 15 + offset, 2, 3);
      }
      paint(base, 56, 1, 32, 28);
      break;
    case 'tailor':
      paint(mid, 0, 1, 144, 28);
      for (const y of [3, 26]) paint(accent, 0, y, 144);
      for (let x = 0; x < 144; x++) {
        const inset = Math.abs((x % 18) - 9);
        paint(trim, x, 6 + inset, 1, 2);
        paint(trim, x, 22 - inset, 1, 2);
      }
      for (let x = 9; x < 144; x += 18) star(paint, x, 15, 4, accent);
      paint(base, 56, 1, 32, 28);
      break;
  }
  crest(pen, id, 72, 15, id === 'convenience' ? cream : accent);
}

// The two original western shelf lips sit at rows 46 and 85. Put the
// bottoms of the packages immediately above them so nothing floats.
function shelves(pen: Pen, id: 'black' | 'convenience') {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish[id];
  paint(base, 0, 0, 224, 128);
  for (const x of [0, 221]) paint(mid, x, 0, 3, 128);
  for (let tier = 0; tier < 3; tier++) {
    const shelf = 45 + tier * 39;
    if (id === 'black') {
      for (let i = 0; i < 5; i++) {
        const left = 4 + i * 44;
        const marked = (i + tier) % 3 === 1;
        const tag = marked ? accent : trim;
        paint('#10131a', left, shelf - 32, 42, 32);
        paint(marked ? '#734035' : (i + tier) % 2 ? '#4a4b49' : '#383841', left + 1, shelf - 31, 40, 29);
        paint('#87816f', left + 1, shelf - 31, 40);
        paint('#19191d', left + 1, shelf - 24, 40, 2);
        for (const x of [left + 1, left + 35]) {
          paint('#66615d', x, shelf - 6, 6, 5);
          paint('#2d2b31', x + 2, shelf - 5, 2, 2);
        }
        paint(tag, left + 11, shelf - 28, 20, 3);
        for (const x of [left + 4, left + 34]) {
          paint(base, x, shelf - 31, 4, 30);
          paint('#80786c', x, shelf - 24, 4, 8);
          paint('#302b2b', x + 1, shelf - 22, 2, 4);
        }
        if (marked) {
          stripes(paint, left + 10, shelf - 13, 3, 7, tag);
        } else {
          paint('#211f25', left + 11, shelf - 17, 20, 10);
          paint('#80786c', left + 15, shelf - 15, 12, 3);
          paint(tag, left + 26, shelf - 10, 3, 2);
        }
      }
    } else {
      // Cooler lights, sealed refills and differently capped bottles.
      for (const x of [10, 120]) {
        paint(mid, x, shelf - 35, 94, 3);
        paint('#84bcb0', x, shelf - 35, 94);
      }
      for (let i = 0; i < 7; i++) {
        const left = 5 + i * 31;
        const tint = [accent, '#e4ad64', '#75c8cf'][(i + tier) % 3]!;
        if ((tier + i) % 3 === 0) {
          paint(mid, left, shelf - 23, 28, 23);
          paint(trim, left + 1, shelf - 22, 25, 4);
          for (const x of [left + 2, left + 23]) paint(trim, x, shelf - 17, 2, 15);
          paint(cream, left + 10, shelf - 16, 6, 13);
          paint(cream, left + 6, shelf - 12, 14, 5);
        } else {
          for (const offset of [0, 14]) {
            const x = left + offset;
            const y = shelf - 16 - ((i + offset + tier) % 4) * 3;
            paint('#54847b', x + 3, y - 5, 6, 7);
            paint(tint, x + 2, y - 7, 8, 4);
            paint(mid, x, y, 12, shelf - y);
            paint(trim, x + 1, y, 2, shelf - y - 1);
            paint(tint, x + 1, y + 4, 10, 9);
            paint(base, x + 3, y + 6, 5, 2);
            paint(cream, x + 3, y + 9, 7);
            paint(cream, x + 2, y + 1, 5, 1);
          }
        }
      }
    }
    paint('#111821', 0, shelf, 224, 4);
    paint(trim, 0, shelf, 224, 1);
  }
}

export function marketSigns(pen: Pen, tex: City['tex']) {
  for (const [index, id] of counters.entries()) {
    panel(pen, tex['market.awning' + index], () => fascia(pen, id));
    panel(pen, tex['market.counter' + index], () => plinth(pen, id));
    panel(pen, tex['market.back' + index], (w, h) => {
      if (id === 'black' || id === 'convenience') shelves(pen, id);
      else {
        const paint = enamel(pen);
        const [base, mid, trim, accent] = finish[id];
        paint(base, 0, 0, w, h);
        paint(mid, 4, 4, w - 8, 36);
        for (const y of [3, 40, h - 6]) paint(accent, 4, y, w - 8);
        label(pen, 'SALVAGE', 50, 16, 2, cream);
        label(pen, 'EXCHANGE', 171, 16, 2, cream);
        crest(pen, id, w / 2, 22, accent);
        // Sorted ingots and tagged cases behind the scales.
        for (let row = 0; row < 2; row++) {
          const shelf = 80 + row * 36;
          for (let col = 0; col < 6; col++) {
            const left = 7 + col * 35;
            const tint = [accent, '#e09369', '#be92ff'][Math.floor(col / 2)]!;
            paint(mid, left, shelf - 25, 33, 25);
            paint(tint, left, shelf - 24, 33, 3);
            paint(trim, left + 4, shelf - 21, 25, 16);
            paint(base, left + 7, shelf - 18, 19, 9);
            paint(tint, left + 10, shelf - 15, 13, 3);
            paint(cream, left + 23, shelf - 19, 5, 3);
          }
          paint(trim, 4, shelf, w - 8, 3);
        }
      }
    });
  }
}

export interface RackLot {
  item: MarketItem;
  picture: OffscreenCanvas | null;
}
export interface CounterArt {
  rack?: readonly RackLot[];
  materials?: readonly RackLot[];
  outfit: OffscreenCanvas | null;
  uniform: string;
  glyph: OffscreenCanvas | null;
  emblem: string;
}

function fittings(pen: Pen, art: CounterArt) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish.convenience;
  paint(base, 0, 0, 224, 128);
  for (const [i, name] of [art.uniform, art.emblem].entries()) {
    const centre = 57 + i * 110;
    const left = centre - 51;
    paint(mid, left, 9, 102, 105);
    for (let x = left + 4; x < left + 99; x += 6) paint('#286461', x, 9, 2, 102);
    for (const x of [left, left + 100]) paint(trim, x, 9, 2, 105);
    paint(base, left + 3, 19, 96, 15);
    paint(accent, left + 3, 18, 96);
    paint(trim, left + 3, 34, 96);
    label(pen, name.toUpperCase(), centre, 24, 1, cream);
    for (const x of [left + 12, left + 89]) {
      star(paint, x, 45, 4, accent);
      star(paint, x, 97, 3, accent);
    }
    paint(accent, left, 112, 102);
    for (let x = left + 5; x < left + 97; x += 8) paint(trim, x, 109, 5);
  }
  if (art.outfit) pen.drawImage(art.outfit, 27, 34, 60, 80);
  if (art.glyph) pen.drawImage(art.glyph, 135, 41, 64, 64);
  for (let i = 0; i < 10; i++) {
    const x = 9 + i * 21;
    paint(['#a5535b', '#e6af69', '#71a3a9', '#558473', '#b78ca9'][i % 5]!, x, 117, 18, 8);
    paint(cream, x + 12, 117, 2, 8);
  }
}

// Pixels come from the deployed inventory sheets. A missing icon leaves the
// named slot empty rather than showing an unrelated gun from another Foundry.
function issued(pen: Pen, lots: readonly RackLot[], pawn: boolean) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish[pawn ? 'tailor' : 'black'];
  paint(base, 0, 0, 224, 128);
  const bay = ({ item, picture }: RackLot, x: number, y: number, width: number, height: number) => {
    const tier = item.kind === 'weapon' ? item.roll?.tier : item.kind === 'part' ? item.tier : undefined;
    const edge = tier === undefined ? trim : (gradeInk[tier] ?? trim);
    paint(mid, x, y, width, height);
    paint('#10181f', x + 1, y + 1, width - 2, height - 2);
    for (let tick = 0; tick <= (tier ?? -1); tick++) paint(edge, x + 3 + tick * 4, y + 2, 3, 2);
    if (picture) {
      const scale = Math.min((width - 6) / picture.width, (height - (pawn ? 24 : 15)) / picture.height);
      const w = Math.round(scale * picture.width),
        h = Math.round(scale * picture.height);
      pen.drawImage(picture, x + Math.floor((width - w) / 2), y + Math.floor((height - (pawn ? 18 : 8) - h) / 2), w, h);
    }
    const surplus = 'surplus' in item && item.surplus;
    const caption = item.name.toUpperCase();
    const wrap = pawn && caption.length > 11 ? caption.lastIndexOf(' ') : -1;
    const centre = x + Math.floor(width / 2);
    if (surplus) {
      paint(accent, x + 1, y + height - 11, width - 2, 10);
      stripes(paint, x + width - 21, y + 2, 2, 5, accent);
    }
    if (wrap > 0) label(pen, caption.slice(0, wrap), centre, y + height - 20, 1, cream);
    label(pen, caption.slice(wrap + 1), centre, y + height - 10, 1, surplus ? base : cream);
    paint(edge, x, y + height - 1, width, 1);
  };
  if (pawn) {
    label(pen, 'ASSAY • MATERIALS', 112, 8, 2, accent);
    lots.forEach((lot, index) => bay(lot, 4 + index * 73, 30, 70, 86));
    return;
  }
  const guns = lots.filter((lot) => lot.item.kind === 'weapon');
  const parts = lots.filter((lot) => lot.item.kind === 'part');
  const skin = lots.find((lot) => lot.item.kind === 'skin');
  guns.forEach((lot, index) => bay(lot, 3 + index * 110, 3, 108, 42));
  if (!guns.length) label(pen, lots.length ? 'FOUNDRY ISSUE' : 'RESTOCKING', 112, 17, 2, accent);
  parts.forEach((lot, index) => {
    const col = index % 3,
      row = Math.floor(index / 3);
    bay(lot, 2 + col * 74, 47 + 39 * row, 73, 37);
  });
  if (skin) bay(skin, 150, 86, 73, 37);
  else {
    stripes(paint, 157, 95, 7, 8, trim);
    label(pen, 'BONDED', 184, 109, 1, accent);
  }
}

// Rollover refreshes only the back plates. Pawn sells the same grades to
// everyone. Personal stacks for sale and a user's receipts stay at the desk.
export function refreshDisplays(queue: GPUQueue, atlas: GPUTexture, tex: City['tex'], art: CounterArt) {
  for (const [index, id] of counters.entries()) {
    const panelRect = tex['market.back' + index];
    if (!panelRect || (id === 'black' && !art.rack) || (id === 'tailor' && !art.materials)) continue;
    const [x, y, w, h] = panelRect;
    const board = new OffscreenCanvas(w, h);
    const pen = board.getContext('2d')!;
    pen.imageSmoothingEnabled = false;
    if (id === 'convenience') fittings(pen, art);
    else if (id === 'black') issued(pen, art.rack!, false);
    else issued(pen, art.materials!, true);
    queue.copyExternalImageToTexture({ source: board }, { texture: atlas, origin: [x, y] }, [w, h]);
  }
}
