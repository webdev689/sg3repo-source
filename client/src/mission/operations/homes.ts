// The buildings of a company town, each drawn in its own frame with its front at +z. Its walls stand where the floor
// plan has them, and nothing painted on a front stands before its door or its windows, which are open. Snow roofs and
// sun screens change the profile of a colony even beyond the distance at which a window reads.
import { bulk } from './breakable.ts';
import { random } from './land.ts';
import { glass, sides, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { onDeck } from './roomArt.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim } from './siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { goods } from './townCover.ts';
import type { Lot, LotKind } from './townPlan.ts';

/** How high a porch or a step lies: a hair under the ground floor, which shows over it. */
const DECK = 0.1;
const snowy = 0xcedde2,
  burnt = 0x6d5d52;

/** What one can tell of a home from any distance: its walls, its roof and where each ends. */
interface Look {
  /** Its front and its back. */
  readonly wall: Colour;
  /** Its sides, and its gables with them. */
  readonly side: Colour;
  readonly top: number;
  readonly cover: Colour;
  /** How far the roof rises over `top`: 0 for a flat one. */
  readonly ridge: number;
  /** How far it stands out over the walls. */
  readonly over: number;
}
/** What each climate puts on a roof: its pitch over a span of 11 m, and its colour. */
const covering = ({ terrain }: Colony, own: Colour) =>
  terrain === 'frost'
    ? { ridge: 3.6, cover: snowy }
    : { ridge: terrain === 'cinder' || terrain === 'desert' ? 0.5 : 1.7, cover: own };
/** It takes the first rolls of the lot's own stream, so near and far agree on it. */
const looks = {
  cottage(c: Colony, broken: boolean) {
    const { rnd, terrain, paint, wallTint } = c,
      snow = terrain === 'frost',
      top = rnd() > 0.72 ? 6.45 : 6,
      side = broken ? 0x63504a : rnd() < 0.53 ? paint : steel;
    const ridge = snow ? 3.6 : terrain === 'cinder' || terrain === 'desert' ? 0.38 : 1.31;
    return { wall: broken ? burnt : wallTint, side, top, cover: snow ? snowy : side, ridge, over: 0.5 };
  },
  terrace(c: Colony, broken: boolean) {
    const own = tone(c.wallTint, 0x4b443d, 0.1 + 0.16 * c.rnd()),
      wall = broken ? burnt : own;
    return { wall, side: wall, top: 6.6, ...covering(c, c.rnd() < 0.5 ? c.paint : steel), over: 0.5 };
  },
  hall(c: Colony, broken: boolean) {
    const wall = broken ? burnt : tone(c.wallTint, 0xffffff, 0.12),
      snow = c.terrain === 'frost';
    return { wall, side: wall, top: 6.4, cover: snow ? snowy : c.paint, ridge: snow ? 5.4 : 4.2, over: 0.8 };
  },
  store(c: Colony, broken: boolean) {
    const wall = broken ? burnt : tone(c.wallTint, 0x5a4a3c, 0.24);
    return { wall, side: frame, top: 6, cover: c.terrain === 'frost' ? snowy : 0x4b4f4e, ridge: 0, over: 0.45 };
  },
  workshop(c: Colony) {
    const wall = tone(c.paint, 0x4b4f4c, 0.4),
      { ridge, cover } = covering(c, c.paint);
    return { wall, side: wall, top: 7, cover, ridge: ridge + 0.6, over: 1 };
  },
  cabin(c: Colony, broken: boolean) {
    return { wall: steel, side: steel, top: 3.2, cover: broken ? rust : c.paint, ridge: 0, over: 0.17 };
  },
} satisfies Partial<Record<LotKind, (c: Colony, broken: boolean) => Look>>;
/** The look of a lot that is a home. */
export const lookOf = (c: Colony, { kind, broken }: Lot) =>
  (looks as Partial<Record<LotKind, (c: Colony, broken: boolean) => Look>>)[kind]?.(c, broken);

const half = (kind: LotKind) => {
  const [w, d] = bulk(kind);
  return [w / 2, d / 2] as const;
};

/** A pitched roof over a box `w` by `d`, its ridge running back from the front or `along` it, both gables closed. */
export function gable(
  c: Colony,
  [w, d]: readonly [number, number],
  y: number,
  ridge: number,
  cover: Colour,
  end: Colour,
  over: number,
  ribs: number,
  along = false,
) {
  const at = (u: number, h: number, v: number): Point => (along ? [v, h, u] : [u, h, v]);
  const [u, v] = along ? [d / 2 + over, w / 2 + over] : [w / 2 + over, d / 2 + over],
    [span, wall] = along ? [d / 2, w / 2] : [w / 2, d / 2];
  for (const s of sides) {
    c.quad(at(0, y + ridge, -v), at(s * u, y, -v), at(s * u, y, v), at(0, y + ridge, v), cover);
    c.box(...at(s * u, y - 0.1, 0), ...at(0.2, 0.3, 2 * v), frame);
    c.tri(at(0, y + ridge * 0.96, s * wall), at(-span, y, s * wall), at(span, y, s * wall), end);
    for (let i = 0; i <= ribs; i++) {
      const z = -v + (2 * v * i) / ribs;
      c.bar(at(0, y + ridge, z), at(s * u, y, z), 0.07, frame, 3);
    }
  }
  c.box(0, y + ridge, 0, ...at(0.26, 0.2, 2 * v), cover);
}
/** A home's roof, with `ribs` over it up close. */
export function roofed(c: Colony, kind: LotKind, { side, top, cover, ridge, over }: Look, ribs = -1) {
  const [w, d] = bulk(kind);
  if (ridge) gable(c, [w, d], top, ridge, cover, side, over, ribs, kind === 'terrace');
  else c.box(0, top + 0.05, 0, w + 2 * over, 0.3, d + 2 * over, cover);
}
/** A home's walls from afar, `high` from the ground. */
export function massed(c: Colony, kind: LotKind, { wall, side }: Look, high: number) {
  const [w, d] = bulk(kind);
  c.box(0, high / 2, 0, w, high, d, wall);
  if (side === wall) return;
  for (const s of sides) {
    const x = s * (w / 2 + 0.02);
    c.quad([x, 0, -d / 2], [x, 0, d / 2], [x, high, d / 2], [x, high, -d / 2], side);
  }
}

/** `n` crystals that have burst a broken home's roof, away from its street corner, which lies open. They stand on the
 *  slab, since one can walk through the rooms under it. */
const grown = (c: Colony, x: number, z: number, { top }: Look, size: number, n: number) =>
  onDeck(c, top + 0.2).breach(x, z, size, n);

/** Panes in a dark frame, `n` of them, on the back wall at `z`, which has no opening of its own on the ground floor. */
function glazing(c: Colony, x: number, y: number, z: number, n: number, broken: boolean) {
  const w = n * 1.02 + 0.3;
  c.box(x, y, z, w, 1.4, 0.2, coal);
  for (let i = 0; i < n; i++) {
    const u = x - w / 2 + 0.66 + i * 1.02,
      v = z - 0.13,
      roll = c.rnd();
    if (broken ? roll < 0.8 : roll < 0.16) continue;
    c.quad(
      [u - 0.43, y - 0.52, v],
      [u + 0.43, y - 0.52, v],
      [u + 0.43, y + 0.52, v],
      [u - 0.43, y + 0.52, v],
      !broken && roll > 0.82 ? lamp : glass,
    );
  }
  c.box(x, y + 0.82, z - 0.3, w + 0.1, 0.12, 0.7, c.paint);
}

function cottage(c: Colony, { broken, seed }: Lot) {
  const { box, quad, tri, terrain, accent, rnd, bar } = c,
    look = looks.cottage(c, broken),
    { wall, side: metal, top: h, ridge } = look,
    [hw, hd] = half('cottage'),
    eaves = hw + look.over;
  const detail = random(seed);
  c.mat(0, 0, 2 * hw + 0.9, 2 * hd + 0.9, 0x393935);
  // An uneven run of paving connects the door to the lane.
  for (let j = 0; !broken && j < 4; j++) {
    const u = (j - 2) * 0.56,
      z = hd + 0.66 + j * 0.0825;
    quad(
      [u, 0.062, z],
      [u + 0.55, 0.062, z + 0.08],
      [u + 0.55, 0.062, z + 1.3],
      [u, 0.062, z + 1.22],
      j === 1 ? 0x686051 : 0x716c61,
    );
  }
  for (const s of sides) {
    for (const end of sides) box(s * (hw - 0.07), h / 2, end * (hd - 0.07), 0.4, h + 0.08, 0.4, frame);
    box(s * (hw - 0.12), h / 2, 0, 0.24, h, 2 * hd, metal);
    for (let i = -2; i <= 2; i++) box(s * (hw + 0.05), h / 2, i * 1.18, 0.1, h - 0.12, 0.094, frame);
  }
  box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  box(0, 0.15, 0, 2 * hw + 0.16, 0.3, 2 * hd + 0.16, frame);
  box(0, h - 0.2, 0, 2 * hw + 0.3, 0.39, 2 * hd + 0.3, metal);
  glazing(c, 1.67, DECK + 1.86, -hd - 0.03, 4, broken);
  if (broken) box(1.69, DECK + 1.86, -hd - 0.24, 4.23, 0.32, 0.12, rust, 0, 0, 0.31);
  // It hangs between the door and the window over it.
  const hot = terrain === 'cinder' || terrain === 'desert';
  if (hot || rnd() < 0.67) c.awning(0, 3.5, hd, 8.54, hot ? 3.5 : 2.12, broken ? rust : accent);
  roofed(c, 'cottage', look, 4);
  box(2.79, h + 0.82, -2.17, 0.76, 3.9, 0.91, steel);
  box(2.79, h + 2.78, -2.17, 1.08, 0.3, 1.16, frame);
  if (terrain === 'desert' || terrain === 'spore') {
    const tilt = Math.atan2(ridge, eaves);
    for (let i = 0; i < 4; i++)
      box(-2.62, h + ridge * 0.54 + 0.21, -2.8 + i * 1.8, 4.27, 0.09, 1.64, 0x203b53, 0, 0, tilt);
    for (const s of sides) box(-2.62 + s * 1.55, h + ridge * (0.54 + s * 0.27) + 0.1, 0, 0.14, 0.26, 7.12, frame);
  }
  if (terrain === 'storm') {
    // Every roof on a storm planet has its own rod, and a strap to earth.
    bar([0, h + ridge, 3.4], [0, h + ridge + 2.7, 3.4], 0.06, steel, 4);
    bar([0, h + ridge, 3.4], [eaves, h, 3.6], 0.04, 0xb0744a, 3);
    bar([eaves, h, 3.6], [eaves, 0, 3.6], 0.04, 0xb0744a, 3);
  }
  // The rain heads leave streaks on the cladding, and the boarding varies without rerolling the next house.
  for (const s of sides) {
    const u = s * 4.16,
      z = hd + 0.02,
      length = 0.39 + detail() * 0.79;
    tri([u - 0.12, h - 0.4, z], [u + 0.15, h - 0.4, z], [u - 0.05, h - 0.4 - length, z], broken ? 0x402b23 : 0x706456);
    const jamb = s * (hw + 0.02);
    for (let j = -2; j <= 2; j++) {
      const v = j * 1.18 + 0.28,
        l = 0.51 + detail() * 1.51;
      tri(
        [jamb, h - 0.4, v - 0.098],
        [jamb, h - 0.4, v + 0.18],
        [jamb, h - 0.4 - l, v - 0.018],
        broken ? 0x352421 : 0x494036,
      );
    }
  }
  if (broken) return grown(c, -1.9, -1.5, look, 5 + rnd() * 4, 6);
  // A flat rain butt under its leader, a bay marker over one window and an intake under the other.
  const u = hw + 0.15,
    v = 2.9;
  bar([u, h, v], [u, 1.24, v], 0.122, frame, 4);
  box(u, 0.71, v, 0.3, 1.48, 1.31, metal);
  box(u, 1.39, v, 0.36, 0.18, 1.42, frame);
  box(u, 0.52, v, 0.34, 0.2, 1.35, accent);
  box(-3.84, 2.86, hd + 0.04, 0.68, 0.65, 0.18, accent);
  for (let i = 0; i < 1 + Math.floor(detail() * 3); i++) box(-4.03 + i * 0.18, 2.86, hd + 0.15, 0.09, 0.35, 0.07, bone);
  if (terrain === 'frost') return;
  box(3.68, 0.78, hd + 0.1, 2.1, 0.42, 0.36, steel);
  for (const i of [-1, 0, 1]) box(3.68 + 0.66 * i, 0.78, hd + 0.3, 0.46, 0.18, 0.1, coal);
}

/** Three homes under one long roof, a shared porch down the front. */
function terrace(c: Colony, { broken, seed }: Lot) {
  const { box, bar, rnd, accent, paint } = c,
    look = looks.terrace(c, broken),
    { wall, top: h, ridge } = look,
    [hw, hd] = half('terrace');
  c.mat(0, 0, 2 * hw + 1, 2 * hd + 1.8, 0x393935);
  box(0, 0.15, 0, 2 * hw + 0.2, 0.3, 2 * hd + 0.2, 0x4a4741);
  box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  for (const i of [-1, 0, 1]) {
    const x = (i * hw) / 1.5;
    glazing(c, x, DECK + 1.9, -hd - 0.04, 3, broken);
    box(x + 1.6, h + ridge * 0.66 + 0.8, -1.2, 0.7, 2.2, 0.7, tone(wall, 0x5a3b30, 0.5));
  }
  box(0, DECK / 2, hd + 1, 2 * hw, DECK, 2, 0x5b4d3d);
  for (const [i, s] of sides.entries()) {
    // A pier beside the door parts the homes. Under the window past it stands a bench, a barrel or nothing.
    box(s * 2.36, h / 2, 0, 0.3, h, 2 * hd + 0.3, frame);
    const roll = rnd(),
      own = [accent, paint, 0x9c4a38, 0x8a7a55][(seed + i) & 3]!;
    if (roll < 0.35) box(s * 5.2, DECK + 0.2, 4.3, 1.7, 0.4, 0.5, 0x7c5b3d);
    else if (roll < 0.7) c.drum(s * 5.2, 4.4, DECK, DECK + 0.9, 0.34, own, 7);
    for (const x of [2.67, 5.33, 8]) bar([s * x, 0, 5.3], [s * x, h - 0.5, 5.3], 0.09, frame);
    box(s * 5.33, DECK + 0.9, 5.34, 2.8, 0.08, 0.08, steel);
  }
  box(0, h - 0.36, hd + 1.1, 2 * hw + 0.6, 0.14, 2.2, broken ? rust : accent, 0, 0.14);
  roofed(c, 'terrace', look, 8);
  if (broken) grown(c, 5 - 10 * rnd(), -1.7, look, 5 + rnd() * 4, 7);
}

/** The meeting hall: the tallest gable in the town, with a clock, a bell mast and a porch wide enough for everyone. */
function hall(c: Colony, { broken }: Lot) {
  const { box, bar, drum, quad, paint, accent } = c,
    look = looks.hall(c, broken),
    { wall, top: h, cover } = look,
    [hw, hd] = half('hall');
  c.mat(0, 0, 14, 21, 0x3e3d39);
  box(0, DECK / 2, 0, 2 * hw + 0.4, DECK, 2 * hd + 0.4, 0x55524a);
  box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  box(0, 0.6, 0, 2 * hw + 0.2, 1, 2 * hd + 0.2, tone(paint, 0x25292a, 0.3));
  roofed(c, 'hall', look, 6);
  for (const s of sides) {
    for (let i = -2; i <= 2; i++) {
      const z = i * 3.3,
        u = s * (hw + 0.13);
      box(s * (hw - 0.06), h / 2, z + 1.65, 0.5, h + 0.02, 0.52, frame);
      box(s * (hw + 0.03), 3.8, z, 0.16, 3, 1.3, coal);
      if (!broken || c.rnd() < 0.3)
        quad(
          [u, 2.4, z - 0.52],
          [u, 2.4, z + 0.52],
          [u, 5.2, z + 0.52],
          [u, 5.2, z - 0.52],
          i % 2 && !broken ? lamp : glass,
        );
    }
    bar([s * 3.1, 0, hd + 2.8], [s * 3.1, 3, hd + 2.8], 0.2, frame, 6);
  }
  // The porch between the door and the upper floor, and the clock over the upper window.
  box(0, DECK / 2, hd + 1.5, 7, DECK, 3, 0x5b4d3d);
  box(0, 3.06, hd + 1.4, 7.4, 0.26, 3.2, paint);
  box(0, 3.2, hd + 2.9, 7.42, 0.5, 0.22, accent);
  bar([0, h + 1.5, hd + 0.02], [0, h + 1.5, hd + 0.3], 1.05, bone, 14);
  box(0, h + 1.9, hd + 0.34, 0.12, 0.8, 0.06, coal);
  box(0.24, h + 1.5, hd + 0.34, 0.6, 0.12, 0.06, coal);
  // The bell mast stands over the ridge, where the whole valley sees it.
  const top = h + look.ridge;
  for (const s of sides)
    for (const t of sides) bar([s * 1.3, top - 1, 5 + t * 1.3], [s * 0.9, top + 3.6, 5 + t * 0.9], 0.14, frame);
  box(0, top + 0.5, 5, 3, 1.4, 3, wall);
  box(0, top + 3.7, 5, 2.6, 0.24, 2.6, paint);
  c.skin(0, 5, top + 3.8, top + 6, 1.7, 0.06, cover === snowy ? cover : accent, paint, 4);
  drum(0, 5, top + 1.9, top + 3, 0.55, 0x8d7a42, 8);
  drum(0, 5, top + 3, top + 3.6, 0.09, frame, 4);
  bar([0, top + 5.9, 5], [0, top + 7.6, 5], 0.06, frame, 3);
  box(0, top + 7.6, 5, 0.24, 0.24, 0.24, broken ? rust : signal);
  if (broken) grown(c, -1.5, -3.5, look, 10, 9);
}

/** The company store: a dark front between wide windows, a deep awning and its goods out on the step. */
function store(c: Colony, lot: Lot) {
  const { broken, seed } = lot,
    { box, bar, paint, accent } = c,
    look = looks.store(c, broken),
    { wall, side, top: h } = look,
    [hw, hd] = half('store');
  c.mat(0, 0, 13, 10, 0x3e3d39);
  box(0, DECK / 2, 1.2, 2 * hw + 1, DECK, 2 * hd + 3.2, 0x5c5850);
  box(0, 1.9, hd - 0.06, 2 * hw - 0.6, 2.7, 0.12, coal);
  box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  for (const s of sides) box(s * (hw + 0.05), h / 2, 0, 0.3, h, 2 * hd + 0.3, side);
  roofed(c, 'store', look);
  box(0, 5.9, hd + 0.35, 2 * hw + 0.6, 0.9, 0.3, paint);
  for (let i = 0; i < 6; i++) box(-3.4 + i * 1.36, 5.9, hd + 0.54, 0.8, 0.56 - (i % 3) * 0.1, 0.08, bone);
  // It hangs between the door and the window over it.
  c.awning(0, 3.5, hd, 2 * hw + 0.4, 2.8, broken ? rust : accent);
  for (const [i, { x, z }] of goods(lot).entries()) c.crate(x, z, [steel, orange, paint][(seed + i) % 3]!, DECK);
  box(3.4, h + 0.4, -2, 2.4, 0.5, 2, trim);
  bar([-4.6, h, -3], [-4.6, 9.4, -3], 0.09, frame, 4);
  for (const y of [7.6, 8.6]) box(-4.6, y, -3, 1.7, 0.09, 0.09, trim);
  if (broken) grown(c, -2.6, -1.5, look, 6, 7);
}

/** The repair shed, its sign between the storeys and a lamp over its yard. */
function workshop(c: Colony, { broken }: Lot) {
  const { box, paint, accent } = c,
    look = looks.workshop(c),
    { wall, top: h } = look,
    [hw, hd] = half('workshop');
  c.mat(0, 0, 15, 12, 0x3c3d3b);
  box(0, DECK / 2, 0, 14.6, DECK, 11.6, 0x4c4c48);
  box(0, h / 2, 0, 2 * hw, h, 2 * hd, wall);
  for (const s of sides) {
    for (const z of [0.05 - hd, 0, hd - 0.05]) box(s * (hw - 0.05), h / 2, z, 0.4, h, 0.4, frame);
    for (const i of [-3, -2, -1, 1, 2, 3])
      box(s * (hw + 0.04), h / 2, i * 1.2, 0.08, h - 0.2, 0.2, tone(paint, 0x20272a, 0.5));
  }
  roofed(c, 'workshop', look, 4);
  box(0, 3.65, hd + 0.1, 2 * hw + 0.4, 0.7, 0.3, accent);
  for (let i = 0; i < 9; i++) box((i - 4) * 1.35, 3.65, hd + 0.27, 0.7, 0.3, 0.04, i % 2 ? coal : bone);
  c.light(-6.4, 7.4, 5.6, broken);
  if (broken) grown(c, -2, -1.6, look, 6, 7);
}

function tower(c: Colony) {
  const { box, bar, drum, skin, paint, accent, wallTint } = c;
  for (const s of sides)
    for (const t of sides) {
      bar([4.12 * s, 0, 4.12 * t], [3.92 * s, 10, 3.92 * t], 0.26, frame);
      bar([4.12 * s, 0.1, 4.12 * t], [-3.92 * s, 10, 3.92 * t], 0.12, rust);
      bar([4.12 * s, 0.1, 4.12 * t], [3.92 * s, 10, -3.92 * t], 0.12, steel);
      box(4.12 * s, 0.31, 4.12 * t, 1.17, 0.79, 1.17, steel);
    }
  drum(-4.02, 0, -0.2, 10, 0.35, paint);
  drum(0, 0, 9.69, 10.14, 4.41, frame);
  skin(0, 0, 10, 15.5, 3.94, 3.94, paint, wallTint);
  drum(0, 0, 11.97, 12.61, 3.97, accent);
  skin(0, 0, 15.48, 17.06, 4.11, 0.55, steel, trim);
  drum(0, 0, 17.05, 17.37, 0.7, frame);
  // Inspection gallery and feed pipe continue down to the pump housing.
  drum(0, 0, 10.07, 10.31, 4.89, frame, 12);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      b = ((j + 1) * Math.PI) / 6;
    const u = 4.68 * Math.sin(a),
      v = 4.68 * Math.cos(a);
    bar([u, 10.23, v], [u, 11.41, v], 0.075, steel, 3);
    if (j !== 1) bar([u, 11.31, v], [4.68 * Math.sin(b), 11.31, 4.68 * Math.cos(b)], 0.1, accent, 3);
  }
  box(0, 4.85, 0, 7.6, 9.7, 7.6, paint);
  // The service floors fill the frame. Keep the external ladder and braces outside their landings.
  for (const y of [3.23, 6.47]) box(0, y, 0, 7.9, 0.21, 7.9, frame);
  drum(0, 0, 17.35, 20, 0.09, frame, 4);
  box(0, 19.91, 0, 0.27, 0.3, 0.27, orange);
  for (const s of sides) bar([3.3 + s * 0.44, 0, 4.07], [3.1 + s * 0.44, 10, 3.97], 0.068, frame);
  for (let j = 0; j < 22; j++) box(3.3 - j * 0.01, 0.32 + j * 0.46, 4.07 - j * 0.005, 0.91, 0.067, 0.11, bone);
}

export const homes = { cottage, terrace, hall, store, workshop, tower };
