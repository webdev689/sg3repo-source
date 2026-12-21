// The Keel's pixel displays (`displays` in The Hollow Orbit's `assets/keel.js`): the orbital sky through the glazing
// and the consoles' screens, each drawn pixel by pixel into its tile from a seed. The screens themselves are
// `screens.ts`.
import { RAUM_MOON } from '../../platform/skyCatalog.ts';
import {
  bg,
  blue,
  cyan,
  deep,
  dim,
  field,
  grid,
  ice,
  screenCargo,
  screenCrew,
  screenData,
  screenMap,
  screenShip,
  sun,
  white,
} from './screens.ts';
import type { Paint } from './pixels.ts';

/** What the screens show of the ship: its modules' tiers, its name, the crew member shown and who is active, the
 *  route plotted, and the crew's suit and rank. */
export interface Setup {
  bridge?: number;
  drives?: number;
  bays?: number;
  name?: string;
  index?: number;
  active?: readonly boolean[];
  route?: number;
  suit?: number;
  rank?: number;
}

/** A screen's drawing calls, each in whole pixels of its tile; colours are `0xrrggbb`. */
export interface Pen {
  px: (x: number, y: number, c: number) => void;
  rect: (x: number, y: number, ww: number, hh: number, c: number) => void;
  line: (x: number, y: number, u: number, v: number, c: number, step?: number) => void;
  path: (points: readonly number[], c: number, step?: number) => void;
  box: (x: number, y: number, ww: number, hh: number, c?: number | null, stroke?: number | null) => void;
  poly: (coords: readonly number[], c: number, stroke?: number) => void;
  text: (s: string, x: number, y: number, c: number, scale?: number) => void;
  ellipse: (
    x: number,
    y: number,
    a: number,
    b: number,
    c: number,
    start?: number,
    end?: number,
    step?: number,
    rot?: number,
  ) => void;
  disc: (x: number, y: number, r: number, c: number) => void;
  star: (x: number, y: number, r: number, c: number, d: number) => void;
  mesh: (x: number, y: number, ww: number, hh: number, space?: number) => void;
  brackets: (x: number, y: number, ww: number, hh: number, c?: number, k?: number) => void;
  bar: (x: number, y: number, count: number, full: number, c?: number, bw?: number, bh?: number) => void;
  header: (title: string, right: string) => void;
  orbital: (texture: string) => void;
  random: () => number;
}

/** What every screen reads besides its pen: the setup with its defaults, and the seeded fractal noise. */
export interface Console {
  bridge: number;
  drives: number;
  bays: number;
  name: string;
  index: number;
  active: readonly boolean[];
  route: number;
  setup: Setup;
  fractal: (x: number, y: number, n?: number, p?: number) => number;
}

/** Paints each display the atlas places through `tile`, from `seed` and what `setup` says of the ship. */
export function displays(
  tile: (id: string, w: number, h: number, fn: Paint) => void,
  seed = 41821,
  setup: Setup = {},
): void {
  const {
    bridge = 1,
    drives = 1,
    bays = 1,
    name = 'IRON VOW',
    index = 0,
    active = [true, true, false, false],
    route = 0,
  } = setup;
  const TAU = Math.PI * 2,
    clamp = (x: number) => Math.max(0, Math.min(1, x));
  const dither = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // prettier-ignore
  const glyph: Readonly<Record<string, string>> = {
    '0':'69bd96','1':'262227','2':'e1168f','3':'e1611e','4':'99f111','5':'f8e11e','6':'68e996',
    '7':'f11244','8':'696996','9':'699716',A:'699f99',B:'e9e99e',C:'788887',D:'e9999e',E:'f8e88f',
    F:'f8e888',G:'788b97',H:'99f999',I:'722227',J:'311196',K:'9acaa9',L:'88888f',M:'9ff999',
    N:'9ddbb9',O:'699996',P:'e99e88',Q:'6999b7',R:'e99ea9',S:'78611e',T:'722222',U:'999996',
    V:'999966',W:'999ff9',X:'996699',Y:'996222',Z:'f1248f','-':'000f00','/':'112488','+':'022720',
    '.':'000002',"'":'220000',' ':'000000','%':'912489',':':'020020','>':'084248','<':'012421'
  };
  function rand(init: number) {
    let n = (seed ^ init) >>> 0;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }
  const lut = new Float32Array(65536),
    r0 = rand(31337);
  for (let k = 0; k < lut.length; k++) lut[k] = r0() * 2 - 1;
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    let u = x - i,
      v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = i & 255,
      b = (i + 1) & 255,
      c = (j & 255) << 8,
      d = ((j + 1) & 255) << 8;
    return (lut[a + c]! * (1 - u) + lut[b + c]! * u) * (1 - v) + (lut[a + d]! * (1 - u) + lut[b + d]! * u) * v;
  }
  function fractal(x: number, y: number, n = 5, p = 0.53) {
    let s = 0,
      k = 1;
    for (let z = 0; z < n; z++) {
      s += noise(x, y) * k;
      k *= p;
      const u = x * 1.62 - y * 1.29 + 2.69;
      y = y * 1.62 + x * 1.29 + 7.3;
      x = u;
    }
    return s;
  }
  function draw(id: string, w: number, h: number, art: (pen: Pen) => void) {
    tile(id, w, h, (ctx) => {
      const image = ctx.createImageData(w, h),
        data = image.data;
      const random = rand(id.length > 6 ? id.length * 18743 + id.charCodeAt(6) * 1299 : 0);
      function px(x: number, y: number, c: number) {
        x = Math.round(x);
        y = Math.round(y);
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const i = (y * w + x) * 4;
        data[i] = c >>> 16;
        data[i + 1] = (c >>> 8) & 255;
        data[i + 2] = c & 255;
        data[i + 3] = 255;
      }
      function rect(x: number, y: number, ww: number, hh: number, c: number) {
        for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) px(x + i, y + j, c);
      }
      function line(x: number, y: number, u: number, v: number, c: number, step = 1) {
        const len = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y)));
        if (len === 0) return px(x, y, c);
        for (let i = 0; i <= len; i += step) px(x + ((u - x) * i) / len, y + ((v - y) * i) / len, c);
      }
      function path(points: readonly number[], c: number, step = 1) {
        for (let i = 2; i < points.length; i += 2)
          line(points[i - 2]!, points[i - 1]!, points[i]!, points[i + 1]!, c, step);
      }
      function poly(coords: readonly number[], c: number, stroke?: number) {
        const n = coords.length;
        let start = h,
          end = 0;
        for (let i = 1; i < n; i += 2) {
          start = Math.min(start, coords[i]!);
          end = Math.max(end, coords[i]!);
        }
        for (let y = Math.ceil(start); y <= end; y++) {
          const xs: number[] = [];
          for (let i = 0; i < n; i += 2) {
            const j = (i + 2) % n,
              ya = coords[i + 1]!,
              yb = coords[j + 1]!;
            if (ya <= y !== yb <= y) xs.push(coords[i]! + ((coords[j]! - coords[i]!) * (y - ya)) / (yb - ya));
          }
          xs.sort((a, b) => a - b);
          for (let i = 0; i < xs.length; i += 2) for (let x = Math.ceil(xs[i]!); x <= xs[i + 1]!; x++) px(x, y, c);
        }
        if (stroke !== undefined) path(coords.concat(coords.slice(0, 2)), stroke);
      }
      function box(x: number, y: number, ww: number, hh: number, c?: number | null, stroke?: number | null) {
        if (c !== undefined && c !== null) rect(x, y, ww, hh, c);
        if (stroke !== undefined && stroke !== null)
          path([x, y, x + ww - 1, y, x + ww - 1, y + hh - 1, x, y + hh - 1, x, y], stroke);
      }
      function text(s: string, x: number, y: number, c: number, scale = 1) {
        for (const ch of s) {
          const pat = glyph[ch] || glyph[' ']!;
          for (let j = 0; j < 6; j++)
            for (let i = 0; i < 4; i++)
              if ((parseInt(pat[j]!, 16) >> (3 - i)) & 1) rect(x + i * scale, y + j * scale, scale, scale, c);
          x += 5 * scale;
        }
      }
      function ellipse(x: number, y: number, a: number, b: number, c: number, start = 0, end = TAU, step = 1, rot = 0) {
        const n = Math.max(1, Math.ceil((Math.max(a, b) * (end - start) * 1.29) / step));
        for (let i = 0; i <= n; i++) {
          const t = start + ((end - start) * i) / n,
            px0 = a * Math.cos(t),
            py0 = b * Math.sin(t);
          px(x + px0 * Math.cos(rot) - py0 * Math.sin(rot), y + px0 * Math.sin(rot) + py0 * Math.cos(rot), c);
        }
      }
      function disc(x: number, y: number, r: number, c: number) {
        for (let v = -r; v <= r; v++) {
          const d = Math.floor(Math.sqrt(r * r - v * v));
          rect(x - d, y + v, d * 2 + 1, 1, c);
        }
      }
      function star(x: number, y: number, r: number, c: number, d: number) {
        for (let i = -r; i <= r; i++) {
          px(x + i, y, d);
          px(x, y + i, d);
        }
        px(x, y, c);
      }
      function mesh(x: number, y: number, ww: number, hh: number, space = 12) {
        rect(x, y, ww, hh, bg);
        for (let i = space - 1; i < ww; i += space) rect(x + i, y, 1, hh, field);
        for (let j = space - 1; j < hh; j += space) {
          rect(x, y + j, ww, 1, field);
          for (let i = space - 1; i < ww; i += space) px(x + i, y + j, dim);
        }
      }
      function brackets(x: number, y: number, ww: number, hh: number, c = cyan, k = 5) {
        for (const a of [1, -1])
          for (const b of [1, -1]) {
            const s = a > 0 ? x : x + ww - 1,
              t = b > 0 ? y : y + hh - 1;
            line(s, t, s + k * a, t, c);
            line(s, t, s, t + k * b, c);
          }
      }
      function bar(x: number, y: number, count: number, full: number, c = cyan, bw = 3, bh = 5) {
        for (let i = 0; i < count; i++) rect(x + i * (bw + 1), y, bw, bh, i < full ? c : grid);
      }
      function header(title: string, right: string) {
        rect(0, 0, w, h, deep);
        rect(2, 2, 252, 13, grid);
        rect(3, 3, 3, 11, cyan);
        for (let i = 0; i < 3; i++) line(10 + i * 4, 11, 14 + i * 4, 5, sun);
        text(title, 28, 6, ice);
        text(right, 231 - right.length * 5, 6, cyan);
        for (let i = 0; i < 4; i++) rect(234 + i * 4, 9 - i, 3, i + 3, i === 3 ? ice : blue);
        rect(3, 16, 250, 1, dim);
        rect(3, 125, 250, 1, dim);
        rect(3, 125, 20, 1, blue);
        for (let i = 0; i < 5; i++) rect(239 + i * 3, 125, 2, 1, blue);
      }
      function orbital(texture: string) {
        const sky = texture === 'sky';
        const dark = [0x040810, 0x060b16, 0x080f1e, 0x0a1424, 0x0d192b, 0x112034, 0x15263d, 0x1a3049, 0x213a52];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            let n = 0;
            if (sky) {
              const dust = fractal(x * 0.011, y * 0.015, 5),
                t = (y - 176 + 0.175 * x) / 60 + 0.56 * dust;
              n = 0.61 + clamp(1 - t * t * 0.35) * (1.52 + fractal(x * 0.042, y * 0.044, 4, 0.6) * 2.02 + 1.36 * dust);
            }
            px(
              x,
              y,
              dark[
                Math.min(dark.length - 1, Math.max(0, Math.floor(n + (dither[(x & 3) + (y & 3) * 4]! / 16) * 0.75)))
              ]!,
            );
          }
        const shades = [0x213342, 0x273c54, 0x2c475d, 0x426083, 0x657691, 0x688fb3, 0x81aeca, 0xddc6b2, 0xd4edff];
        for (let i = 0; i < w * h * 0.008; i++) {
          const x = 3 + Math.floor(random() * (w - 6)),
            y = 3 + Math.floor(random() * (h - 6)),
            k = random() ** 3;
          if (k > 0.96) star(x, y, 1, 0xd5e5ee, 0x263853);
          else px(x, y, shades[Math.floor(k * shades.length)]!);
        }
        for (const [u, v] of [
          [0.09, 0.44],
          [0.212, 0.261],
          [0.308, 0.658],
          [0.343, 0.412],
          [0.525, 0.218],
          [0.732, 0.148],
          [0.898, 0.273],
        ] as const) {
          const x = Math.round(u * w),
            y = Math.round(v * h);
          star(x, y, sky ? 3 : 2, white, 0x274359);
          star(x, y, 1, white, 0x6992b3);
        }
        if (!sky) return;
        // The two celestial bodies share a sun. Terrain is sampled on the
        // sphere and quantized before rendering the atmospheric boundary.
        function body(cx: number, cy: number, r: number, satellite: boolean) {
          // prettier-ignore
          const sea = satellite ? [0x0b1420,0x172235,0x22334a,0x33455c,0x4b6276,0x60788f,0x8998a3,0xb4bfbf] :
            [0x060e1a,0x0b182a,0x0e2137,0x12324e,0x174668,0x1e5676,0x246d89,0x3c8d9d,0x62acc1];
          // prettier-ignore
          const rock = satellite ? sea : [0x0a1321,0x142534,0x1d3844,0x274952,0x355d61,0x436e71,0x557f7e,0x699593,0x83aba4];
          const cloud = [0x121f32, 0x21384a, 0x365669, 0x477083, 0x5d879b, 0x759fae, 0x83b6c3, 0xa2cbd0, 0xd0e6e1];
          const atmosphere = [0x12243a, 0x15324c, 0x225170, 0x346d91, 0x4e95b9, 0x73b7ce, 0x94d0dc, 0xb7e7e9, 0xecffef];
          for (let y = Math.max(0, cy - r - 24); y < Math.min(h, cy + r + 24); y++)
            for (let x = Math.max(0, cx - r - 24); x < Math.min(w, cx + r + 24); x++) {
              const a = (x - cx) / r,
                b = (y - cy) / r,
                z2 = 1 - a * a - b * b,
                dist = r * (1 - Math.sqrt(1 - z2));
              const sun = -0.761 * a - 0.452 * b,
                di = (dither[(x & 3) + (y & 3) * 4]! - 0.5) / 16;
              if (dist < 0) {
                if (!satellite) {
                  const k = Math.floor(clamp(sun + 0.04) * Math.exp(dist * 0.166) * 8.8 + di);
                  if (k > 0) px(x, y, atmosphere[k - 1]!);
                }
                continue;
              }
              const z = Math.sqrt(z2),
                light = sun - 0.482 * z,
                u = (0.817 * a - 0.183 * b + 0.547 * z) * 6.2,
                v = (-0.183 * a + 0.817 * b + 0.547 * z) * 6.2;
              const base = fractal(u + 12, v - 42, 6, 0.61),
                detail = fractal(u * 5 - 12, v * 6, 4),
                erosion = fractal(u * 17, v * 19, 3);
              const height = base + 0.24 * detail + 0.11 * erosion;
              let c = height > 0.14 ? rock : sea;
              let lit = Math.max(0, light + 0.075) * 7.3 + 0.18;
              if (satellite) lit = lit + (height + 0.35) * 1.6;
              else {
                if (height > 0.14) lit += Math.max(-0.5, 0.5 * detail + 0.32 * erosion);
                const warp = fractal(1.26 * u, 1.66 * v),
                  layer = fractal(2.25 * u + 1.3 * warp, 6.42 * v + 2 * base + 1.8 * warp, 6, 0.57) + 0.27 * erosion;
                if (layer > 0.34) {
                  c = cloud;
                  lit += Math.min(1.7, (layer - 0.45) * 2.8);
                } else if (layer > 0.16) lit += 0.46;
                const s = clamp(1 - dist / 25);
                if (s > 0.04) {
                  lit += s * 1.21;
                  if (s > 0.57) c = c === cloud ? cloud : atmosphere;
                }
                if (dist < 4.2) {
                  lit += Math.min(2.5, (4.2 - dist) * 0.8);
                  c = atmosphere;
                }
              }
              const index = Math.max(0, Math.min(c.length - 1, Math.floor(lit + di * 0.62)));
              let col = c[index]!;
              if (!satellite && height > 0.07 && height < 0.29 && light < 0.018 && c !== cloud) {
                const city = fractal(3 * u - 7, 2.2 * v + 5, 3);
                if (city > 0.53 && random() > 0.72) col = random() > 0.7 ? 0xf0bc76 : 0x976447;
              }
              px(x, y, col);
            }
        }
        // The deck's fixed angular window looks 37 degrees east and 10 degrees up.
        // It sees the same satellite as the landing. The nearby host occludes it.
        const [east, up, south] = RAUM_MOON.direction;
        const scale = w / Math.PI;
        const x = w / 2 + scale * (Math.atan2(east, -south) - (37 * Math.PI) / 180);
        const y = h / 2 - scale * (Math.asin(up) - (10 * Math.PI) / 180);
        body(Math.round(x), Math.round(y), Math.round(scale * RAUM_MOON.radius), true);
        body(673, 371, 299, false);
      }
      art({ px, rect, line, path, box, poly, text, ellipse, disc, star, mesh, brackets, bar, header, orbital, random });
      if (id.startsWith('screen')) {
        // Low energy phosphor falloff within the viewing glass.
        for (let y = 0, o = 0; y < h; y++)
          for (let x = 0; x < w; x++, o += 4) {
            const fall = 1 - 0.22 * ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2) - (y % 2 ? 0.06 : 0);
            data[o]! *= fall;
            data[o + 1]! *= fall;
            data[o + 2]! *= fall;
          }
      }
      ctx.putImageData(image, 0, 0);
    });
  }
  const screen = { bridge, drives, bays, name, index, active, route, setup, fractal };
  draw('sky', 768, 320, ({ orbital }) => orbital('sky'));
  draw('space', 256, 128, ({ orbital }) => orbital('space'));
  draw('screenShip', 256, 128, (pen) => screenShip(pen, screen));
  // Edge-to-edge astrometry. Only the plotted stars, sky and geometry of the
  // route are etched into the glass. Interaction belongs to the station UI.
  draw('screenMap', 432, 192, (pen) => screenMap(pen, screen));
  draw('screenData', 256, 128, (pen) => screenData(pen));
  // Technical projection of insulated work clothing. No text or interface
  // furniture is baked into the physical console. Equipment alters the drawing.
  draw('screenCrew', 432, 192, (pen) => screenCrew(pen, screen));
  draw('screenCargo', 256, 128, (pen) => screenCargo(pen));
}
