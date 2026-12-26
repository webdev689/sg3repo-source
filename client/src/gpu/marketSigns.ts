// Pixel lettering and painted enamel on the original High Market awnings.
// These are in-world decals in the scene atlas, sampled by the same nearest filter as the faction signs.
import { counters, marketNames, type MarketId } from '../platform/market.ts';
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
  armory: 'PLEDGE REQUIRED',
  tailor: 'MATERIALS • TRADE',
};
function label(pen: Pen, text: string, x: number, y: number, scale: number, color: string, pitch = scale) {
  pen.fillStyle = color;
  const start = Math.floor(x - ((text.length * 6 - 1) * pitch) / 2);
  let position = 0;
  for (const glyph of text) {
    const columns = capitals[glyph] ?? [];
    for (let i = 0; i < columns.length; i++) {
      const left = Math.floor((position + i) * pitch);
      const width = Math.floor((position + i + 1) * pitch) - left;
      for (let j = 0; j < 7; j++) if (columns[i]! & (1 << j)) pen.fillRect(start + left, y + j * scale, width, scale);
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
    case 'armory':
      // Structural blue plate with the outline of a pair of caliper jaws.
      paint(mid, 1, 2, 214, 36);
      for (let step = 0; step < 8; step++) {
        paint(base, 49 - step, 4 + step, 118 + step * 2, 32 - step * 2);
      }
      for (const edge of [-1, 1]) {
        const centre = 108 + edge * 80;
        paint(trim, centre - 20, 7, 40, 2);
        paint(trim, centre - 20, 31, 40, 2);
        for (let i = 0; i < 3; i++) {
          for (let y = 0; y < 16; y++) {
            paint(i === 0 ? accent : trim, centre + edge * (10 - i * 10 - Math.abs(8 - y)) - 2, 12 + y, 5);
          }
        }
      }
      paint(accent, 53, 3, 110, 2);
      label(pen, name, 108, 8, 2, cream, 3);
      label(pen, stock, 108, 26, 1, accent);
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
    case 'armory':
      for (const x of [2, 89]) {
        paint(mid, x, 3, 53, 24);
        for (const y of [6, 15]) {
          paint(base, x + 2, y, 49, 8);
          paint(trim, x + 5, y, 43);
          paint('#738796', x + 19, y + 2, 15, 3);
          paint(accent, x + 4, y + 3, 4, 2);
        }
      }
      for (let x = 4; x < 142; x += 4) paint(x % 16 === 4 ? accent : trim, x, 0, 1, x % 16 === 4 ? 4 : 2);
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
      else if (id === 'armory') rack(pen);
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
  // The narrow service walk behind both rows has its own set of signs.
  const changes: Record<string, string> = {
    NURSERY: 'MARKET',
    BAKEHOUSE: 'BLACK MARKET',
    'OVEN 01': 'LOCKER',
    COMPRESSOR: 'ARMORY',
    'FILTER EXCHANGE': 'PAWN',
  };
  for (const [key, rect] of Object.entries(tex)) {
    const name = changes[key.split('|')[0]!];
    if (name)
      panel(pen, rect, (w, h) => {
        pen.clearRect(0, 0, w, h);
        // The old Nursery plate is only 77 texels wide. Condense the new
        // name to the plate while keeping whole pixel columns.
        const pitch = Math.min(2, (w - 4) / (name.length * 6 - 1));
        label(pen, name, w / 2, Math.floor((h - 14) / 2), 2, cream, pitch);
      });
  }
}

export interface CounterArt {
  outfit: OffscreenCanvas | null;
  uniform: string;
  glyph: OffscreenCanvas | null;
  emblem: string;
}

// Public signs share one atlas. Keep both cases sealed until the commander
// opens the private Armory counter, where their pledge selects the models.
function rack(pen: Pen) {
  const paint = enamel(pen);
  const [base, mid, trim, accent] = finish.armory;
  paint(base, 0, 0, 224, 128);
  for (const [i, name] of ['DAILY WEAPONS', 'PLEDGE REQUIRED'].entries()) {
    const left = i * 110 + 4;
    const centre = left + 53;
    paint(mid, left, 9, 106, 108);
    paint(trim, left, 10, 106, 2);
    paint(base, left + 2, 16, 102, 21);
    paint(accent, left + 3, 16, 100, 2);
    label(pen, name, centre, 25, 1, cream);
    paint('#586d83', left + 2, 38, 102, 46);
    for (let x = left + 5; x < left + 102; x += 7) for (let y = 41; y < 83; y += 7) paint(mid, x, y, 2, 2);
    for (const x of [left + 21, left + 81]) {
      paint(mid, x, 38, 4, 46);
      paint(trim, x, 38, 1, 44);
      paint(base, x - 2, 66, 8, 5);
      paint('#afbac0', x - 2, 66, 8, 2);
    }
    // The two strapped blue cases echo the powered clasps on the workbench.
    paint('#10131a', left + 5, 45, 96, 26);
    paint('#454b59', left + 6, 46, 94, 23);
    paint('#898179', left + 6, 46, 94);
    paint(trim, left + 6, 51, 94, 2);
    paint('#19191d', left + 6, 53, 94, 2);
    for (const x of [left + 19, left + 79]) {
      paint(base, x, 46, 9, 24);
      paint(mid, x - 2, 50, 13, 13);
      paint(accent, x, 52, 9, 2);
      paint(trim, x + 2, 57, 5, 4);
    }
    for (const x of [left + 43, left + 59]) paint('#19191d', x, 56, 3, 9);
    paint('#aaa091', left + 43, 59, 19, 3);
    for (const x of [left + 7, left + 92]) paint('#898179', x, 64, 7, 4);
    for (const x of [left + 3, left + 55]) {
      paint(base, x, 87, 48, 26);
      for (let j = 0; j < 6; j++) {
        const casing = x + 4 + j * 7;
        paint('#75563b', casing, 94, 5, 14);
        paint(accent, casing, 96, 2, 11);
        paint('#bc8656', casing + 1, 91, 3, 5);
        paint('#d9c597', casing, 106, 5, 2);
      }
      paint(trim, x, 104, 48, 2);
    }
    paint('#6b7a84', left, 117, 106, 4);
    paint('#9fa7a7', left, 117, 106, 1);
  }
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

// Only the Market's small back panel changes at rollover.
export function refreshDisplays(queue: GPUQueue, atlas: GPUTexture, tex: City['tex'], art: CounterArt) {
  const panelRect = tex['market.back' + counters.indexOf('convenience')];
  if (!panelRect) return;
  const [x, y, w, h] = panelRect;
  const board = new OffscreenCanvas(w, h);
  const pen = board.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  fittings(pen, art);
  queue.copyExternalImageToTexture({ source: board }, { texture: atlas, origin: [x, y] }, [w, h]);
}
