// Cache small pieces of the three sights. Keep every bolt off the centre glass and every
// painted part off the live gauges. There is no viewport-sized buffer or per-frame bake.
import type { Painter } from '../arms/painter.ts';
import { clamp, ease } from './shared.ts';
import {
  black,
  bolt,
  face,
  type Finish,
  finishes,
  type Frame,
  gasket,
  grille,
  lead,
  rim,
  socket,
  sprite,
} from './vehicleOpticsMetal.ts';

const profile = {
  panther: { rail: 4, post: 6, width: 86, drop: 49 },
  meerkat: { rail: 10, post: 14, width: 147, drop: 75 },
  mastiff: { rail: 6, post: 9, width: 89, drop: 98 },
};

/** The slanted visor lips still cover part of the rectangular HUD at the top corners.
 * Test the outside of the impact ring against the same bevel used by the cached sprite. */
export function clearsBrow(frame: Frame, x: number, y: number, w: number, close: number) {
  const { post, drop, rail, width } = profile[frame];
  const zoom = ease(close);
  const u = Math.min(x, w - x) + Math.round(14 * zoom) - 11;
  const v = y + Math.round(38 * zoom) - 11;
  if (v >= drop) return true;
  const k = clamp((v - rail) / (drop - rail));
  const reach = frame === 'panther' ? 1 - Math.sqrt(1 - (1 - k) ** 2) : 1 - k;
  return u > post + (width - post) * reach + 2;
}

function brow(p: Painter, frame: Frame, skin: Finish) {
  const { box, bevel, line } = p;
  const { plate, low, high, trim } = skin;
  const { width, drop, post, rail } = profile[frame];
  if (frame === 'panther') {
    // A thin moulded eyecup and a split retaining ring follow the rounded roof-camera lens.
    for (let y = 0; y < drop; y++) {
      const edge = post + Math.round((width - post) * (1 - Math.sqrt(1 - (1 - y / drop) ** 2)));
      box(0, y, edge + 7, 1, '#09253046');
      box(0, y, edge + 2, 1, black);
      box(0, y, edge, 1, low);
      box(0, y, edge - 2, 1, plate);
      box(0, y, edge - 3, 1, gasket);
      if (edge > 18) box(0, y, edge - 8, 1, lead);
    }
    bevel(-6, -6, 36, 28, 6, black, plate);
    bolt(p, 14, 9, 5);
    box(31, 4, 17, 2, trim);
    box(50, 4, 4, 2, high);
    return;
  }
  // A cast, stepped periscope on the Meerkat. The Mastiff has a thinner welded arch with a
  // polished ram behind the laminated seal. Reflection stays within a few pixels of the frame.
  for (const [margin, tone] of [
    [10, '#0f252838'],
    [5, '#13292d60'],
    [2, black],
    [0, high],
    [-2, plate],
    [-6, low],
    [-10, lead],
  ] as const) {
    face(p, rail, drop, 0, width + margin, 0, Math.max(1, post + margin), tone);
  }
  if (frame === 'meerkat') {
    face(p, 0, 19, 0, 179, 0, 143, black);
    face(p, 0, 16, 0, 173, 0, 141, plate);
    face(p, 0, 11, 0, 165, 0, 143, low);
    box(94, 13, 47, 1, high);
    line(124, 20, 55, 55, high);
    line(113, 24, 81, 40, rim);
    bevel(6, -8, 74, 38, 6, black, low);
    grille(p, 18, 4, 9, 9);
    bolt(p, 69, 20, 4);
    bolt(p, 24, 48, 5);
    for (let i = 0; i < 3; i++) line(85 + i * 5, 12, 81 + i * 5, 18, trim);
  } else {
    face(p, 0, drop - 4, 0, 62, 0, 4, black);
    face(p, 0, drop - 16, 0, 47, 0, 4, low);
    line(71, 9, 8, 85, high);
    line(67, 9, 10, 77, rim);
    line(63, 9, 11, 71, plate);
    for (let i = 0; i < 7; i++) {
      line(31 - i * 3, 32 + i * 5, 42 - i * 3, 39 + i * 5, black);
      line(31 - i * 3, 33 + i * 5, 42 - i * 3, 40 + i * 5, plate);
    }
    face(p, 10, 35, 46, 65, 26, 44, black);
    face(p, 12, 32, 47, 61, 31, 44, trim);
    bolt(p, 52, 17, 4);
    bolt(p, 36, 29, 3);
    box(93, 3, 25, 2, high);
    box(93, 5, 9, 1, trim);
  }
}

function jamb(p: Painter, frame: Frame, { plate, low, high, trim }: Finish) {
  const w = profile[frame].post;
  p.box(0, 0, w + 5, 216, '#0b1a2238');
  p.box(0, 0, w, 216, black);
  p.box(0, 0, w - 2, 216, plate);
  p.box(0, 0, w - 4, 216, low);
  p.box(w - 3, 55, 1, 91, high);
  if (frame === 'meerkat') {
    for (const y of [15, 158]) {
      p.bevel(-4, y, 15, 42, 3, black, low);
      bolt(p, 5, y + 8, 3);
      bolt(p, 5, y + 34, 3);
      for (let j = 0; j < 4; j++) p.box(0, y + 14 + j * 3, 8, 1, black);
    }
  } else if (frame === 'mastiff') {
    p.box(2, 18, 2, 180, rim);
    for (const y of [16, 182]) {
      p.box(0, y, 8, 16, black);
      p.box(0, y + 2, 7, 10, plate);
      p.box(0, y + 8, 7, 3, trim);
    }
  } else p.box(0, 106, 5, 3, trim);
}

function chin(p: Painter, frame: Frame, { plate, low, high, trim }: Finish) {
  const tank = frame === 'meerkat';
  const w = tank ? 132 : frame === 'mastiff' ? 102 : 74;
  const top = tank ? 9 : 18;
  for (const [dy, tone] of [
    [0, '#07181c50'],
    [4, black],
    [7, high],
    [9, plate],
    [15, low],
    [19, lead],
  ] as const) {
    face(p, top + dy, 70, 0, profile[frame].post - 1, 0, w - dy * 1.6, tone);
  }
  if (tank) {
    grille(p, 26, 54, 7, 9);
    bolt(p, 18, 41);
    p.box(69, 61, 12, 3, trim);
  } else if (frame === 'mastiff') {
    p.line(9, 35, 68, 65, high);
    p.line(11, 39, 40, 54, trim);
    bolt(p, 17, 53, 5);
  } else bolt(p, 13, 58, 4);
}

function rail(p: Painter, { plate, low, high }: Finish, h: number) {
  p.box(0, 0, 128, h, black);
  p.box(0, 1, 128, h - 2, low);
  p.box(0, h - 2, 128, 1, plate);
  p.box(6, h - 2, 21, 1, high);
  if (h >= 9) {
    p.box(9, 2, 101, 3, lead);
    p.box(17, 2, 27, 1, plate);
    bolt(p, 119, 4, 3);
  }
}

// The replaceable sight cassette is a single row of glass. Behind the centre window a
// narrow pointer follows the bearing of the actual hull. The three shrouds fit the same insert.
function cassette(p: Painter, frame: Frame, { plate, low, high, trim }: Finish) {
  const lip = frame === 'meerkat' ? 5 : frame === 'mastiff' ? 19 : 12;
  face(p, 0, 28, lip, 188 - lip, 0, 188, black);
  face(p, 2, 28, lip + 1, 187 - lip, 3, 185, plate);
  face(p, 3, 28, lip + 3, 185 - lip, 6, 182, low);
  p.box(lip + 4, 2, 178 - 2 * lip, 1, high);
  p.bevel(22, 4, 144, 23, 4, black, plate);
  p.bevel(25, 6, 138, 19, 3, black, '#0b191c');
  p.box(30, 7, 128, 1, '#526561');
  p.box(36, 7, 23, 1, '#99b5ad');
  p.box(30, 23, 128, 1, '#40504d');
  p.box(85, 9, 1, 13, '#455a5c');
  p.box(102, 9, 1, 13, '#455a5c');
  for (const x of [16, 172]) {
    bolt(p, x, 18, 3);
    p.box(x - 3, 23, 7, 2, trim);
  }
}

function adjuster(p: Painter, frame: Frame, { low, plate, trim }: Finish) {
  if (frame === 'meerkat') {
    p.bevel(-6, 0, 31, 35, 5, black, low);
    socket(p, 7, 17, 13, trim);
    p.line(6, 18, 11, 12, rim);
  } else {
    p.bevel(-8, 3, 24, 28, 4, black, plate);
    p.box(0, 10, 12, 13, black);
    p.box(0, 13, 8, 6, trim);
    p.box(0, 14, 6, 1, rim);
    bolt(p, 8, 26, 3);
  }
}

type Station = Record<'brow' | 'post' | 'chin' | 'top' | 'bottom' | 'control' | 'console', OffscreenCanvas>;
function* station(frame: Frame): Generator<void, Station> {
  const skin = finishes[frame],
    { rail: h } = profile[frame];
  const cap = sprite(180, 100, (p) => brow(p, frame, skin));
  yield;
  const post = sprite(20, 216, (p) => jamb(p, frame, skin));
  yield;
  const base = sprite(136, 70, (p) => chin(p, frame, skin));
  yield;
  const header = sprite(128, h, (p) => rail(p, skin, h));
  yield;
  const sill = sprite(128, h + 2, (p) => rail(p, skin, h + 2));
  yield;
  const control = sprite(26, 36, (p) => adjuster(p, frame, skin));
  yield;
  const panel = sprite(188, 28, (p) => cassette(p, frame, skin));
  return { brow: cap, post, chin: base, top: header, bottom: sill, control, console: panel };
}
const cache = new Map<Frame, Station>();
const builds = new Map<Frame, ReturnType<typeof station>>();
export const opticsReady = (frame: Frame) => cache.has(frame);
export function warmOptics(frame: Frame) {
  if (cache.has(frame)) return;
  let build = builds.get(frame);
  if (!build) builds.set(frame, (build = station(frame)));
  const step = build.next();
  if (step.done) {
    cache.set(frame, step.value);
    builds.delete(frame);
  }
}

export function caseOf(frame: Frame) {
  while (!cache.has(frame)) warmOptics(frame);
  return cache.get(frame)!;
}
