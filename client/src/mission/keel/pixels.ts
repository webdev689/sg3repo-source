// ChatGPT's pixel library for the Keel (`pixelLibrary` in The Hollow Orbit's `assets/keel.js`), the one raster engine
// its browser build and its offline compiler share: the palettes, the lettering and the sheet each ship's atlas is
// painted into. The surfaces are `surface.ts`; the pixel displays are `displays.ts`.
import { panels, relayColors } from '../../platform/relay.ts';
import { liveryOf } from '../../platform/liveries.ts';
import { displays, type Setup } from './displays.ts';
import { cap, mix, newCanvas, paper, tone } from './ink.ts';
import { surface } from './surface.ts';
import { rangeSign, relaySign } from './frame.ts';

/** One material: its picture and its size in pixels. */
export interface Tile {
  w: number;
  h: number;
  canvas: OffscreenCanvas;
}

/** Paints a tile's canvas, `w` by `h`. */
export type Paint = (ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) => void;

/** Paints the tile `key` and keeps it, unless the atlas has no place for it. */
export type TileMaker = (key: string, w: number, h: number, draw: Paint) => void;

/** Where a tile sits in an atlas. */
export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An atlas's size and the place of each of its tiles. */
export interface Index {
  size: readonly [number, number];
  tiles: Readonly<Record<string, Slot>>;
}

/** A ship's materials, each tile by its key, and what they were made from. */
export interface Materials {
  tiles: Record<string, Tile>;
  tile: TileMaker;
  letter(s: string, m: string): string;
  colors: Record<string, string>;
  seed: number;
  faction: string;
  vessel: string;
  wear: number;
  exterior: boolean;
  setup: Setup;
}

// prettier-ignore
const glyphs: Readonly<Record<string, string>> = {
  A:'0E11111F111111', B:'1E11111E11111E', C:'0F10101010100F', D:'1E11111111111E', E:'1F10101E10101F',
  F:'1F10101E101010', G:'0F10101711110F', H:'1111111F111111', I:'0E04040404040E', J:'0702020212120C',
  K:'11121418141211', L:'1010101010101F', M:'111B1515111111', N:'11191915131311', O:'0E11111111110E',
  P:'1E11111E101010', Q:'0E11111115120D', R:'1E11111E141211', S:'0F10100E01011E', T:'1F040404040404',
  U:'1111111111110E', V:'11111111110A04', W:'1111111515150A', X:'11110A040A1111', Y:'11110A04040404',
  Z:'1F01020408101F', 0:'0E11131519110E', 1:'040C040404040E', 2:'1E01010E10101F', 3:'1E01010E01011E',
  4:'02060A121F0202', 5:'1F10101E01011E', 6:'0E10101E11110E', 7:'1F010204080808', 8:'0E11110E11110E',
  9:'0E11110F01010E', ' ':'00000000000000', '-':'0000001F000000', '+':'0004041F040400', '>':'10080402040810',
  '<':'01020408040201', '/':'01010204081010', '|':'04040404040404', ':':'00040400040400', '.':'00000000000606',
  '·':'00000004000000', '!':'04040404040004', '?':'0E110102040004', "'":'04040000000000', '#':'000A1F0A1F0A00',
  '[':'0E08080808080E', ']':'0E02020202020E', '_':'0000000000001F', '=':'00001F001F0000', '×':'00110A040A1100',
  '•':'00040E1F0E0400', '→':'0004021F020400', '←':'0004081F080400',
};
const roles = ['paint', 'paintDark', 'stripe', 'trim', 'hull', 'hullA', 'hullB'];
// prettier-ignore
const base: Readonly<Record<string, string>> = {
  hull:'#617687', hullA:'#465b6a', hullB:'#859ba9', plate:'#354450', edge:'#a3b1b8', ivory:'#e4e0cf', black:'#111b25',
  rubber:'#1e2932', amber:'#e29a39', copper:'#b66d4b', glass:'#15344a', seat:'#6b5142', paint:'#ac3335',
  paintDark:'#65212a', stripe:'#e9d7ad', trim:'#c3945e', litWhite:'#ffeed1', litBlue:'#aadffd', litCyan:'#60deff',
  litAmber:'#ffb24b', litRed:'#ff5944', litGreen:'#81edba', litDim:'#4591aa', floor:'#445363', grate:'#35414a',
  rib:'#29333c', wall:'#5e7283', hatch:'#5b7079', ceiling:'#384655', hazard:'#f4b648', keys:'#202d38', vent:'#293641',
  band:'#778a97', lip:'#a2afb3', plateEdge:'#617789', hullC:'#394e59', recess:'#131e29', coal:'#202c39', void:'#0a111d',
  engine:'#45515c', brass:'#c69e6b', mark:'#d3ceb8', darkGlass:'#112834', paintLight:'#c45049', litWindow:'#9bcfe2',
  litCold:'#5896b8', litWarm:'#ffcf87', litBeacon:'#ff6039', litIce:'#bcedff', litArc:'#58d1fa', litBlueDrive:'#3c95dd',
  litPilot:'#9bf1ce', nameInk:'#eddbb1',
  brushed:'#72818a', tread:'#53626a', caution:'#e3a741', service:'#617580', seam:'#5f7381', circuit:'#294550',
};
// prettier-ignore
const fittings = {
  plate:'#35444f', gun:'#2c3945', band:'#758894', lip:'#9aabb1', plateEdge:'#566b79', recess:'#131d29', coal:'#1d2832',
  void:'#09121e', engine:'#46515c', vent:'#263340', copper:'#a96c46', brass:'#c89e66', mark:'#d5cfb6', glass:'#284558',
  darkGlass:'#182e3b', litWindow:'#9ed6e7', litCold:'#5e9abb', litWarm:'#ffcf87', litBeacon:'#ff5930', litIce:'#bcedff',
  litArc:'#5dd8ff', litBlue:'#257fc0', litAmber:'#f79940', litPilot:'#9bf1ce',
};
/** An outside palette: the hull's own colours and paint around the fittings every faction shares, in the order the
 *  reference lists them. */
function outside(...[hull, hullA, hullB, hullC, paint, paintDark, paintLight, stripe, trim]: string[]) {
  return { hull, hullA, hullB, hullC, ...fittings, paint, paintDark, paintLight, stripe, trim };
}
// Additional finishes use one set of pigments inside and out. The original four
// keep both of their authored palettes for existing registries.
function finish(index: number, steel: string, shadow: string, highlight: string, trim: string) {
  const { paint, stripe } = liveryOf(index);
  return {
    deck: [mix(paint, steel, 0.2), shadow, mix(stripe, steel, 0.23), trim, steel, tone(steel, 0.72), tone(steel, 1.28)],
    hull: outside(steel, tone(steel, 0.82), tone(steel, 1.2), tone(steel, 0.7), paint, shadow, highlight, stripe, trim),
  };
}

// prettier-ignore
const finishes = [
  finish(4, '#929898', '#817d72', '#ebe9dd', '#ba804d'),
  finish(5, '#595c5c', '#794916', '#f1c85d', '#b28d57'),
  finish(6, '#535662', '#762f19', '#fb8d4c', '#b8784d'),
  finish(7, '#4e657b', '#25496b', '#a6d9df', '#c69f62'),
  finish(8, '#393e46', '#191f29', '#515b63', '#aa7848'),
  finish(9, '#5f6554', '#424d30', '#a3af73', '#a37c51'),
  finish(10, '#554957', '#5b2b41', '#d78791', '#c08c72'),
  finish(11, '#857a6d', '#72533b', '#dfcba9', '#a8744b'),
];

// prettier-ignore
export const schemes: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(finishes.map((finish, i) => [liveryOf(i + 4).palette, finish.deck])),
  crimson: ['#803732', '#502927', '#b5ab93', '#96714b', '#737876', '#464d4c', '#a2a49a'],
  jovian: ['#314a69', '#253147', '#bbaa71', '#9e7945', '#656f76', '#404850', '#929d9d'],
  saturnian: ['#355954', '#203e39', '#c0aa78', '#a4844e', '#888d7b', '#545f55', '#b4b5a1'],
  dorset: ['#584660', '#342d40', '#c3b8b7', '#897459', '#6d7278', '#474851', '#a1a1a1'],
  steel: ['#405255', '#293637', '#b1b5aa', '#957d61', '#6b7272', '#454a4b', '#9ba29d'],
};
// prettier-ignore
const exteriorPalettes: Readonly<Record<string, Record<string, string | undefined>>> = {
  ...Object.fromEntries(finishes.map((finish, i) => [liveryOf(i + 4).palette, finish.hull])),
  crimson: outside('#506371', '#445764', '#607480', '#3a4d5a', liveryOf(0).paint, '#621e25', '#ce4b43', liveryOf(0).stripe, '#c99963'),
  jovian: outside('#394a60', '#2a3b50', '#526682', '#25354a', liveryOf(1).paint, '#162b63', '#396cd6', liveryOf(1).stripe, '#e3aa28'),
  saturnian: outside('#949c91', '#727e75', '#b0b3a8', '#606e6d', liveryOf(2).paint, '#224740', '#49937c', liveryOf(2).stripe, '#eac373'),
  dorset: outside('#484657', '#38374a', '#636273', '#333341', liveryOf(3).paint, '#342c52', '#8f76ab', liveryOf(3).stripe, '#bf9e71'),
  steel: outside('#435b61', '#3d5259', '#577078', '#34464b', liveryOf(-1).paint, '#263b40', '#566f78', liveryOf(-1).stripe, '#b7a178'),
};

/** Every material of a ship's faction, worn by `wear` (0 to 100); with `only`, just the tiles its atlas places. */
export function makeMaterials(
  seed = 9627,
  faction = 'crimson',
  hullName = 'IRON VOW',
  exterior = false,
  wear = 43,
  setup: Setup = {},
  only: Readonly<Record<string, Slot>> | null = null,
): Materials {
  const tiles: Record<string, Tile> = {},
    palette = schemes[faction];
  // The palettes below are laid over these as the reference's `Object.assign` lays them; the repo's check reads that
  // call as a write into the page.
  let colors: Record<string, string> = { ...base };
  if (!palette) throw Error('Unknown faction ' + faction);
  roles.forEach((r, i) => (colors[r] = palette[i]!));
  if (exterior) {
    colors = { ...colors, ...(exteriorPalettes[faction] as Record<string, string>) };
    colors['nameInk'] = '#e9d5b7';
  }
  // Coatings on the inside are exposed to work lights and repeated handling.
  // Keep the exterior pigments in their original palette.
  // prettier-ignore
  if (!exterior) colors = { ...colors,
    floor:'#555957', wall:'#82847c', ceiling:'#444b49', plate:'#384041', plateEdge:'#717975',
    brushed:'#888e89', grate:'#414845', service:'#6f766f', hatch:'#636e69', vent:'#363b39',
    seam:'#464e4e', rib:'#343a39', tread:'#555955', edge:'#999e96', black:'#161c1b',
    rubber:'#202423', copper:'#916141', glass:'#1a3238', ivory:'#bfbbab', brass:'#97744e',
    caution:'#a98046', hazard:'#ac8548', amber:'#b78946', litWhite:'#daf1ff', litBlue:'#6ce1ff',
    litCyan:'#78b2b9', litAmber:'#df9951', litRed:'#d15841', litGreen:'#86ac91',
    litDim:'#587d80', litIce:'#bfdbd4', litArc:'#7eacab', paintLight:mix(colors['paint']!,'#bcb8a4',.26)
  };
  const age = cap(wear, 100) / 100;
  function rng(key: string): () => number {
    let t = (seed ^ 0x85ebca6b) >>> 0;
    for (const c of key) {
      t = Math.imul(t ^ c.charCodeAt(0), 0x01000193) >>> 0;
      t ^= t >>> 15;
    }
    return () => {
      t |= 0;
      t = (t + 0x6d2b79f5) | 0;
      let n = Math.imul(t ^ (t >>> 15), 1 | t);
      n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }
  const tile: TileMaker = (key, w, h, draw) => {
    if (only && !only[key]) return;
    const canvas = newCanvas(w, h),
      ctx = paper(canvas);
    ctx.imageSmoothingEnabled = false;
    draw(ctx, w, h);
    tiles[key] = { w, h, canvas };
  };
  function letter(s: string, m: string): string {
    const key = 'label_' + s + '_' + m;
    if (tiles[key]) return key;
    const col = colors[m];
    if (!col) throw Error('Unknown ink ' + m);
    for (const ch of s) if (!glyphs[ch]) throw Error('Unknown glyph ' + ch + ' in ' + s);
    const engraving = m === 'nameInk' || m === 'void';
    if (engraving) s = hullName;
    // Keep the same nameplate UV footprint for every accepted hull name.
    const w = engraving ? 188 : Math.max(1, s.length * 6 - 1),
      h = engraving ? 28 : 7;
    tile(key, w, h, (ctx) => drawLettering(ctx, s, col, 0, 0, w, h, engraving));
    return key;
  }
  const shop = { colors, exterior, age, rng, tiles };
  for (const k of Object.keys(colors)) {
    if (only && !only[k]) continue;
    if (k.startsWith('lit')) {
      tile(k, 8, 8, (c) => {
        c.fillStyle = colors[k]!;
        c.fillRect(0, 0, 8, 8);
      });
    } else surface(k, shop);
  }
  if (!exterior) {
    displays(tile, (seed + 32194) >>> 0, { ...setup, name: hullName });
    // Filter the ink and opaque backing together, including on the smaller mip levels.
    tile('litSolRelay', relaySign.w, relaySign.h, drawSolRelay);
    tile('litRange', rangeSign.w, rangeSign.h, (ctx, w, h) => {
      ctx.fillStyle = colors['black']!;
      ctx.fillRect(0, 0, w, h);
      drawLettering(ctx, rangeSign.title, colors['litWhite']!, 0, 0, w, h, false);
    });
  }
  return { tiles, tile, letter, colors, seed, faction, vessel: hullName, wear: Math.round(age * 100), exterior, setup };
}

/** `s` in the block letters, in `col`, fitted into `w` by `h` at `x`, `y`; engraved with a dark top and a light foot
 *  where `engraving`. */
export function drawLettering(
  ctx: OffscreenCanvasRenderingContext2D,
  s: string,
  col: string,
  x: number,
  y: number,
  w: number,
  h: number,
  engraving = true,
): void {
  const n = s.length * 6 - 1,
    dx = engraving ? w / Math.max(n, 71) : w / n,
    off = x + (w - n * dx) / 2;
  const dy = h / 7;
  for (let k = 0; k < s.length; k++) {
    const code = glyphs[s[k]!] || glyphs['?']!;
    for (let j = 0; j < 7; j++) {
      const bits = parseInt(code.slice(j * 2, j * 2 + 2), 16);
      for (let i = 0; i < 5; i++)
        if (bits & (16 >> i)) {
          const a = off + (k * 6 + i) * dx,
            l = Math.round(a),
            r = Math.round(a + dx),
            t = Math.round(y + j * dy);
          ctx.fillStyle = col;
          ctx.fillRect(l, t, r - l, Math.round(y + (j + 1) * dy) - t);
          if (engraving && dy >= 3) {
            if (j === 0 || !(parseInt(code.slice(j * 2 - 2, j * 2), 16) & (16 >> i))) {
              ctx.fillStyle = tone(col, 0.75);
              ctx.fillRect(l, t, r - l, 1);
            }
            if (j === 6 || !(parseInt(code.slice(j * 2 + 2, j * 2 + 4), 16) & (16 >> i))) {
              ctx.fillStyle = tone(col, 1.12);
              ctx.fillRect(l, t + dy - 1, r - l, 1);
            }
          }
        }
    }
  }
}

// Painted once with the ship's atlas. Keep the four icons legible at the next mip
// without relying on the accent colour to identify a service.
export const drawSolRelay: Paint = (ctx, w, h) => {
  const ink = '#07151e';
  const paper = '#e3f4ee';
  const gold = relayColors[2];
  const fill = (color: string, x: number, y: number, width = 1, height = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  const line = (color: string, x: number, y: number, u: number, v: number, weight = 1) => {
    const steps = Math.max(Math.abs(u - x), Math.abs(v - y), 1);
    for (let i = 0; i <= steps; i++)
      fill(color, Math.round(x + ((u - x) * i) / steps), Math.round(y + ((v - y) * i) / steps), weight, weight);
  };
  const ring = (x: number, y: number, radius: number, color: string) => {
    for (let i = 0; i < radius * 8; i++) {
      const turn = (Math.PI * i) / (radius * 4);
      fill(color, x + Math.round(radius * Math.cos(turn)), y + Math.round(radius * Math.sin(turn)), 2, 2);
    }
  };
  fill(ink, 0, 0, w, h);
  for (let i = 0; i < h; i += 5) fill('#0b2128', 0, i, w);
  for (const radius of [6, 15]) ring(28, 23, radius, gold);
  for (const sign of [-1, 1]) {
    fill(gold, 28, 23 + sign * 11 - 8, 2, 18);
    fill(gold, 28 + sign * 12 - 7, 23, 16, 2);
  }
  fill(paper, 27, 22, 4, 4);
  drawLettering(ctx, 'SOL RELAY', paper, 56, 13, 159, 21, false);
  for (let i = 0; i < 4; i++) fill(relayColors[i]!, 239 + 9 * i, 27 - 5 * i, 6, 6 + 5 * i);
  fill('#355762', 8, 45, w - 16);
  const beds = ['#103632', '#29253e', '#352b24', '#142e43'];
  panels.forEach((panel, i) => {
    const name = panel.toUpperCase();
    const x = 7 + (i % 2) * 139;
    const y = 51 + Math.floor(i / 2) * 49;
    const color = relayColors[i]!;
    const bed = beds[i]!;
    fill(bed, x, y, 135, 44);
    fill(color, x, y, 3, 44);
    fill(color, x, y, 14, 2);
    fill(color, x + 129, y + 42, 6, 2);
    fill(color, x + 133, y + 38, 2, 6);
    const a = x + 21,
      b = y + 21;
    if (!i) {
      // Three helmets, each with a dark visor.
      for (const offset of [-9, 9, 0]) {
        const high = b - (offset ? 6 : 11);
        fill(bed, a + offset - 5, high - 1, 12, 17);
        fill(color, a + offset - 2, high, 6, 2);
        fill(color, a + offset - 4, high + 2, 10, 9);
        fill(ink, a + offset - 3, high + 5, 8, 3);
        fill(color, a + offset - 2, high + 11, 6, 2);
        line(color, a + offset - 4, high + 14, a + offset - 6, high + 16, 2);
        line(color, a + offset + 4, high + 14, a + offset + 6, high + 16, 2);
      }
    } else if (i === 1) {
      for (const side of [-1, 1]) {
        line(color, a, b - 13, a + side * 6, b - 6, 2);
        line(color, a + side * 6, b - 6, a, b + 13, 2);
        line(color, a + side * 6, b, a + side * 13, b - 4, 2);
        line(color, a + side * 13, b - 4, a + side * 10, b + 5, 2);
        line(color, a + side * 10, b + 5, a, b + 13, 2);
      }
      fill(paper, a, b - 8, 2, 12);
    } else if (i === 2) {
      ring(a, b - 2, 11, color);
      fill(bed, a - 3, b - 14, 8, 24);
      fill(color, a, b - 14, 2, 22);
      fill(color, a - 5, b - 5, 12, 2);
      fill(color, a - 7, b + 8, 16, 2);
      fill(color, a - 11, b + 12, 24, 2);
    } else {
      fill(color, a - 9, b - 8, 24, 18);
      fill(ink, a - 7, b - 6, 20, 14);
      for (const side of [-1, 1]) line(color, a + 2 + side * 11, b - 8, a + 2, b + 1, 2);
      for (const offset of [-3, 2]) fill(color, a - 15, b + offset, 5, 2);
    }
    drawLettering(ctx, '0' + (i + 1), color, x + 40, y + 7, 11, 7, false);
    fill(color, x + 55, y + 10, 10);
    drawLettering(ctx, name, paper, x + 40, y + 21, Math.round((name.length * 6 - 1) * 1.16), 10, false);
  });
};

/** Labels are made on demand, including when measuring a sheet before painting it. */
export function materialTile(assets: Materials, key: string): Tile {
  if (!assets.tiles[key] && key.startsWith('label_')) {
    const split = key.lastIndexOf('_');
    assets.letter(key.slice(6, split), key.slice(split + 1));
  }
  const tile = assets.tiles[key];
  if (!tile) throw Error('Missing vessel material ' + key);
  return tile;
}

/** The atlas `index` places, painted from `assets`. */
export function drawSheet(assets: Materials, index: Index): OffscreenCanvas {
  const a = newCanvas(...index.size),
    c = paper(a);
  c.imageSmoothingEnabled = false;
  for (const [k, t] of Object.entries(index.tiles)) {
    const tile = materialTile(assets, k);
    const { w, h } = t;
    if (tile.w !== w || tile.h !== h) throw Error('Texture dimensions changed for ' + k);
    blitTile(c, tile.canvas, t);
  }
  return a;
}

/** Draws `canvas` at its slot, its edge pixels repeated two pixels out into the gutter around it. */
export function blitTile(c: OffscreenCanvasRenderingContext2D, canvas: OffscreenCanvas, { x, y, w, h }: Slot): void {
  c.imageSmoothingEnabled = false;
  c.drawImage(canvas, x, y);
  for (const r of [-1, 0, 1])
    for (const s of [-1, 0, 1]) {
      if (!r && !s) continue;
      c.drawImage(
        canvas,
        r > 0 ? w - 1 : 0,
        s > 0 ? h - 1 : 0,
        r ? 1 : w,
        s ? 1 : h,
        x + (r > 0 ? w : r < 0 ? -2 : 0),
        y + (s > 0 ? h : s < 0 ? -2 : 0),
        r ? 2 : w,
        s ? 2 : h,
      );
    }
}
