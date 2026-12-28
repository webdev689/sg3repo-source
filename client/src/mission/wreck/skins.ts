// The wreck's panels: wall, deck, seam, roof, badge and screen, and the specimen bank's safety glass, each painted
// once on a 2D canvas the renderer then draws. The worker has no document, so each is an OffscreenCanvas, painted
// with the same calls in the same order.
import { abyss, brass, mark, verdigris } from './insignia.ts';
import { abs, black, copper, dark, edge, iron, max, seed, steel, tint } from './kit.ts';

// Sparse rivets and exposed-metal scars, indexed by surface. Keel's interior
// pixel density is 64 px/m. Scuffed paint and occlusion are baked, never noisy in time.
/** Every painted surface, by its key: each is painted the first time it is asked for, then kept. */
export const tiles = new Map<string, OffscreenCanvas>();

/** The panel `kind` (`'wall'`, `'deck'`, `'seam'`, `'roof'`, `'badge'` or `'screen'`) number `id`. */
export function skin(kind: string, id: number): OffscreenCanvas {
  const key = kind + id;
  if (tiles.has(key)) return tiles.get(key)!;
  const screen = kind === 'screen',
    wall = kind === 'wall',
    roof = kind === 'roof',
    deck = kind === 'deck',
    seam = kind === 'seam',
    badge = kind === 'badge';
  const W = screen ? 96 : seam ? 48 : 128,
    H = screen ? 56 : 128,
    c = new OffscreenCanvas(W, H);
  const b = c.getContext('2d')!,
    rand = seed(7117 + id * 91 + kind.length);
  const rect = (x: number, y: number, w: number, h: number, col: string) => {
    b.fillStyle = col;
    b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const pix = (x: number, y: number, u: number, v: number, t: number, col: string) => {
    for (let i = 0, n = max(abs(u - x), abs(v - y)); i <= n; i++)
      rect(x + ((u - x) * i) / n - t * 0.5, y + ((v - y) * i) / n - t * 0.5, t, t, col);
  };
  const base = screen
    ? '#12212e'
    : roof
      ? '#213140'
      : seam
        ? '#24313d'
        : badge
          ? abyss
          : wall
            ? ['#364959', '#314357', '#39515f', '#394b56'][id % 4]!
            : ['#3c4850', '#39434c', '#414b50', '#37444d'][id % 4]!;
  rect(0, 0, W, H, black);
  rect(1, 1, W - 2, H - 2, base);
  if (!screen) {
    for (let i = 0; i < 190; i++)
      rect(rand() * W, rand() * H, 2 + rand() * 12, rand() * 6 + 1, tint(base, 0.92 + rand() * 0.16));
    // Staining follows the base material. Wall runs are vertical and deck
    // abrasion crosses the molded tread at a shallow angle.
    if (seam) {
      for (let y = 4; y < H; y += 5) {
        rect(5, y, W - 10, 4, black);
        rect(6, y + 3, W - 12, 1, iron);
      }
      for (let x = 9; x < W - 7; x += 14) rect(x, 0, 2, H, dark);
    } else if (wall) {
      for (const k of [4, 100]) {
        rect(6, k, 116, 1, dark);
        rect(6, k + 1, 116, 1, tint(base, 1.25));
      }
      rect(2, 81, 124, 7, tint(verdigris, 0.71));
      rect(2, 90, 124, 2, tint(brass, 0.76));
      for (let i = 0; i < 8; i++) rect(8, 8 + i * 3, 32 + rand() * 15, 2, dark);
      for (let i = 0; i < 7; i++) rect(84 + 5 * i, 111, 4, 4, i === id ? brass : abyss);
      for (let i = 0; i < 13; i++) rect(7 + rand() * 114, 2, 1 + rand() * 3, 5 + rand() * 50, '#070b1028');
    } else if (deck) {
      for (let i = 0; i < 2; i++) {
        const x = i ? 111 : 7;
        rect(x, 10, 10, 15, dark);
        rect(x + 1, 11, 8, 13, black);
        rect(x + 1, 15, 8, 3, iron);
        rect(x, 112, 10, 2, dark);
      }
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 15; i++) {
          const x = 23 + j * 24,
            y = 11 + i * 7;
          pix(x, y, x + 6, y + 3, 2, '#2a333b');
          pix(x, y + 1, x + 6, y + 4, 1, '#596166');
        }
    } else if (roof) {
      rect(9, 14, 110, 100, dark);
      rect(11, 16, 106, 96, abyss);
      for (let y = 28; y < 100; y += 8) rect(21, y, 86, 3, black);
    } else if (badge)
      mark((x, y, X, Y, t, col) => pix(64 + x * 54, 64 - y * 54, 64 + X * 54, 64 - Y * 54, t * 54, col));
    if (wall || roof || deck) {
      const oxidized = wall || roof;
      for (let i = 0; i < (oxidized ? 16 : 9); i++) {
        const x = rand() * W,
          y = oxidized ? (rand() > 0.44 ? 7 : 83) : rand() * 120;
        for (let j = 0; j < 12; j++) {
          const w = 1 + rand() * 3,
            h = rand() * 39;
          const c = j % 3 ? '#180f0f25' : '#090b152e';
          if (oxidized) rect(x + (rand() - 0.5) * 13, y, w, h, c);
          else rect(x, y + (rand() - 0.5) * 9, h, 1, c);
        }
      }
      if (wall) {
        if (id % 2 === 0) {
          rect(70, 9, 49, 36, '#1c2e39');
          rect(72, 11, 45, 30, '#3b5561');
          for (let i = 0; i < 6; i++) rect(76, 14 + i * 4, 30 + rand() * 8, 2, '#14212c');
        }
        if (id > 1) {
          rect(4, 55, 120, 1, '#1d262d');
          rect(4, 56, 120, 1, '#597074');
          for (let i = 0; i < 5; i++) rect(9 + 7 * i, 66, 5, 7, i === 2 ? '#afa384' : '#283442');
        }
        for (let i = 0; i < 80; i++) {
          const y = i % 2 ? 82 : 2;
          rect(rand() * 125, y + rand() * 9 - 2, rand() * 7, 1, i % 3 ? '#212935' : '#806d59');
        }
      }
    }
    for (const x of [2, W - 3])
      for (const y of [2, H - 3]) {
        rect(x > 6 ? W - 9 : 5, y > 6 ? H - 8 : 5, 4, 3, black);
        rect(x > 6 ? W - 8 : 6, y > 6 ? H - 7 : 6, 2, 1, steel);
      }
    for (let i = 0; i < 180; i++) {
      const x = rand() * W,
        y = rand() * H;
      rect(x, y, 1 + rand() * 2, 1, rand() > 0.35 ? '#05070c50' : '#d5ceb338');
    }
    for (let i = 0; i < 18; i++) {
      const x = rand() * W,
        y = rand() * H;
      pix(x, y, x + rand() * 16 - 8, y + rand() * 17, 1, '#03090c60');
    }
    for (let i = 0; i < 7; i++) {
      const col = '#0609111c';
      rect(0, i, W, 1, col);
      rect(0, H - i - 1, W, 1, col);
      rect(i, 0, 1, H, col);
      rect(W - i - 1, 0, 1, H, col);
    }
    // The slot behind each latch and the lip under each slat take the
    // shadow. Burnish only the high, exposed edge. Keep the art's seed.
    if (deck) {
      for (const x of [7, 111]) {
        rect(x - 1, 9, 12, 2, '#0a1219b0');
        rect(x - 1, 10, 2, 15, '#080e17a0');
        rect(x + 1, 25, 9, 1, '#a8b4ae9b');
      }
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 15; i++) {
          const x = 23 + j * 24,
            y = 11 + i * 7;
          rect(x + 3, y + 4, 4, 1, '#10171e54');
          if ((i + j * 3 + id) % 4 === 0) rect(x, y + 1, 3, 1, '#d8be957b');
        }
    } else if (seam) {
      for (let y = 4; y < H; y += 5) {
        rect(7, y, W - 14, 1, '#010609a0');
        rect(7, y + 4, W - 14, 1, '#75929459');
      }
    } else if (roof) {
      for (let y = 28; y < 100; y += 8) {
        rect(21, y - 1, 86, 1, '#859caa64');
        rect(21, y + 3, 86, 2, '#030810b3');
      }
    }
    rect(1, 1, W - 2, 1, edge);
    rect(1, 1, 1, H - 2, iron);
  } else {
    for (let y = 0; y < H; y += 2) rect(0, y, W, 1, '#1a3343');
    for (let i = 0; i < 33; i++) rect(rand() * W, rand() * H, rand() * 40, 1, rand() > 0.75 ? '#5fa1a1' : '#20414f');
    rect(0, 0, W, 3, verdigris);
    for (let i = 0; i < 6; i++) rect(8, 9 + i * 6, rand() * 29 + 14, 2, i === 1 ? '#d69668' : '#6faaa6');
    for (let i = 0; i < 18; i++) rect(8 + i * 4, 46, 3, 3, rand() > 0.75 ? copper : steel);
    for (let k = 0; k < 6; k++) {
      let x = 64,
        y = 24;
      for (let i = 0; i < 5; i++) {
        const u = x + rand() * 10 - 5 + (k % 2 ? 7 : -7),
          v = y + rand() * 18 - 9 + (k % 3 ? 4 : -5);
        pix(x, y, u, v, 3, black);
        pix(x, y, u, v, 1, '#65969e');
        x = u;
        y = v;
      }
    }
    for (let i = 0; i < 22; i++) {
      const x = 57 + rand() * 16,
        y = 21 + rand() * 12;
      rect(x, y, 2 + rand() * 9, 1 + rand() * 8, black);
      if (i < 16) rect(x + rand() * 13 - 11, y + rand() * 14 - 10, rand() * 5, 1, i % 3 ? '#79aeb2' : '#d9a973');
    }
    for (let i = 0; i < 8; i++) rect(35 + rand() * 37, 9 + rand() * 32, rand() * 28, 1, '#080d18');
  }
  tiles.set(key, c);
  return c;
}

// Dithered safety glass retains transparent pixels in the opaque texture pass.
// Condensation collects at the foot and along the glazing bars.
/** The specimen bank's safety glass. */
export function glass(): OffscreenCanvas {
  const key = 'dr-laminate';
  const saved = tiles.get(key);
  if (saved) return saved;
  const sheet = new OffscreenCanvas(96, 128);
  const ctx = sheet.getContext('2d')!,
    rand = seed(4931);
  for (let x = 0; x < 96; x++) {
    const drip = rand() < 0.05 ? rand() * 48 : 0;
    for (let y = 0; y < 128; y++) {
      const frost = Math.max(0, (y - 109) / 19, (8 - x) / 8, (x - 87) / 9);
      if ((x + y * 3) % 16 === 1 || rand() < frost * 0.59 || y < drip) {
        ctx.fillStyle = (x + y * 0.44) % 64 < 9 ? '#60818a' : rand() > 0.5 ? '#476979' : '#365767';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  tiles.set(key, sheet);
  return sheet;
}

// A single continuous panorama folded over the torn deck. Fine ash and
// the warm edge of the cloud shelf are stable when the player looks around.
export function daylight(): OffscreenCanvas {
  const key = 'dr-sky';
  const image = tiles.get(key);
  if (image) return image;
  const sky = new OffscreenCanvas(384, 384),
    ctx = sky.getContext('2d')!,
    rng = seed(8003);
  const air = ctx.createRadialGradient(143, 74, 4, 177, 133, 267);
  air.addColorStop(0, '#ffe4b1');
  air.addColorStop(0.27, '#e6ae86');
  air.addColorStop(0.46, '#aa8990');
  air.addColorStop(0.77, '#667994');
  air.addColorStop(1, '#425970');
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, 384, 384);
  for (let i = 0; i < 28; i++) {
    const x = rng() * 445 - 64,
      y = rng() * 400;
    for (let j = 0; j < 22; j++) {
      const offset = rng() * 101;
      const v = Math.floor(y - 0.27 * offset + rng() * 17);
      ctx.fillStyle = j % 4 === 0 ? '#ffddaf34' : i % 3 ? '#634b6030' : '#a2adc137';
      ctx.fillRect(Math.floor(x + offset), v, 5 + Math.floor(rng() * 42), 1 + Math.floor(rng() * 5));
    }
  }
  tiles.set(key, sky);
  return sky;
}
