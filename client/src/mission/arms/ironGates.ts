// The kit's three open sights use a common rear fitting within each foundry.
// Spur, collar and fence are seen at the distance of each model's front post.
import { ink, type IronPlate } from './ironPlate.ts';
import type { Sight } from './sights.ts';

// tools/guns/kit/solid.glsl — cradle and spur. The slanted gap, inner octagon
// and foot are separate measurements. Rouge has the short, narrow receiver.
export function crimson({ poly, block, halves }: IronPlate, { weapon, width, mount }: Sight) {
  const shadow = 0x171e26,
    iron = 0x303c47,
    steel = 0x5c6b78,
    pale = 0xacbdc5,
    warm = 0xad2430;

  if (weapon === 'Claret') {
    // A fork protects the ivory insert. The base sits behind the open cradle.
    poly(ink, -7, 17, -6, 10.5, -3, 8, 3, 8, 6, 10.5, 7, 17);
    poly(iron, -5.5, 12, -3, 9, 3, 9, 5, 12);
    block(shadow, -5, 12, 10, 5);
    halves((l) => {
      poly(ink, 1, 10, 3.5, 6.5, 4.5, 1, 6.5, 1, 5.5, 8, 4.5, 11);
      poly(l ? steel : iron, 3, 8, 4.5, 6.5, 5, 2, 5.5, 2, 5, 7, 4, 9);
      block(l ? pale : steel, 4.5, 1, 1.5, 0.5);
    });
    poly(ink, -1, 0, 1, 0, 1.5, 7, 3, 10, -3, 10, -1.5, 7);
    poly(steel, -0.5, 1, 0, 1, 0, 7, -1.5, 9, -1, 7);
    block(iron, 0, 1, 0.5, 6);
  } else {
    const short = weapon === 'Rouge',
      long = weapon === 'Sanguine';
    const edge = short ? 4.5 : long ? 5.5 : 6,
      collar = short ? 7 : long ? 9 : 6,
      shoulder = short ? 8 : long ? 12 : 10;
    poly(
      ink,
      -shoulder,
      16,
      -shoulder + 1,
      collar + 3,
      -edge,
      collar - 1,
      edge,
      collar - 1,
      shoulder - 1,
      collar + 3,
      shoulder,
      16,
    );
    poly(iron, -shoulder + 2, collar + 3, -edge + 1, collar, edge - 1, collar, shoulder - 2, collar + 3);
    block(shadow, -shoulder + 2, collar + 3, 2 * shoulder - 4, 5);
    halves((l) => {
      poly(ink, 1.5, collar, edge - 2.5, collar - 2, edge - 1.5, 0.5, edge + 0.5, 0.5, edge, collar + 1);
      poly(l ? steel : iron, edge - 2, collar - 1, edge - 1, 1.5, edge, 1.5, edge - 1, collar);
      block(l ? pale : steel, edge - 1.5, 0.5, 1.5, 0.5);
    });
    poly(ink, -1, 0, 1, 0, 1.5, collar - 2, 3, collar, -3, collar, -1.5, collar - 2);
    block(steel, -0.5, 1, 0.5, collar - 2);
    block(iron, 0, 1, 0.5, collar - 2);
    if (long) block(pale, -8, 12, 13, 0.5);
    else if (short) block(steel, -4.5, 9, 7, 1);
    else {
      block(shadow, -8, 8, 16, 2);
      block(pale, -7, 8, 9, 0.5);
    }
  }
  const w = width + 1.5,
    a = w - 5,
    tip = weapon === 'Rouge' ? 7 : weapon === 'Insurgent' ? 10 : weapon === 'Sanguine' ? 10.5 : 9.5;
  const h = mount - 54,
    f = h - 3.5,
    k = weapon === 'Rouge' ? 6 : weapon === 'Sanguine' ? 9 : 8,
    t = weapon === 'Rouge' ? -13 : -17.5;
  const joint = weapon === 'Rouge' ? 4.5 : 6;
  halves((l) => {
    poly(
      ink,
      0,
      h + 0.5,
      0,
      f - 4.5,
      k,
      f - 4.5,
      a - 0.5,
      joint,
      a - 0.5,
      -6.5,
      tip,
      t + 2.5,
      tip + 2.5,
      t,
      tip + 5.5,
      t + 0.5,
      w + 1,
      -8.5,
      w + 1,
      joint + 2.5,
      k + 5,
      f - 0.5,
      k + 3,
      f - 0.5,
      k + 5,
      h + 0.5,
    );
    poly(
      l ? steel : iron,
      0,
      h - 2,
      0,
      f - 3.5,
      k + 0.5,
      f - 3.5,
      a + 0.5,
      joint + 0.5,
      a + 0.5,
      -7,
      tip + 1.5,
      t + 2.5,
      tip + 3,
      t + 1,
      tip + 5.5,
      t + 2,
      w,
      -8,
      w,
      joint + 2,
      k + 3,
      f + 0.5,
      0,
      f + 0.5,
    );
    poly(
      l ? 0x8193a1 : 0x586876,
      tip + 2.5,
      t + 2.5,
      tip + 3.5,
      t + 1.5,
      tip + 5.5,
      t + 2.5,
      w,
      -8,
      w,
      -2,
      w - 1.5,
      -3,
      w - 1.5,
      -7,
    );
    poly(
      l ? pale : 0x93a3af,
      tip + 1.5,
      t + 2.5,
      tip + 2.5,
      t + 1.5,
      a + 1.5,
      -8,
      a + 2.5,
      -7,
      a + 2.5,
      -3,
      a + 1,
      -4,
      a + 1,
      -7,
    );
    poly(
      l ? iron : shadow,
      a + 1.5,
      -1,
      w,
      -4,
      w,
      joint - 1,
      k + 3,
      f - 2.5,
      3.5,
      f - 1.5,
      0,
      f - 1.5,
      0,
      f - 3,
      k + 1,
      f - 3,
      a + 1.5,
      joint + 0.5,
    );
    poly(
      l ? pale : steel,
      0,
      f - 4,
      k + 0.5,
      f - 4,
      a,
      joint + 0.5,
      a,
      joint - 2,
      a + 1,
      joint - 2,
      a + 1,
      joint + 1,
      k + 1,
      f - 3,
      0,
      f - 3,
    );
    poly(0x641925, 0, f - 1.5, k + 1, f - 1.5, w - 1.5, joint, w, joint, w, joint + 2.5, k + 3.5, f, 0, f);
    poly(l ? 0xe94b51 : warm, 0, f - 1.5, k + 1.5, f - 1.5, w - 1, joint, w - 0.5, joint + 1, k + 3, f - 1, 0, f - 0.5);
    block(shadow, a, -2, 5, 4);
    block(warm, a + 0.5, -1.5, 4, 3);
    block(0xff7c5d, a + 0.5, -1, 3.5, 2);
    block(0xffdfb4, a + 0.5, -1, 1, 1.5);
  });
  const foot = weapon === 'Rouge' ? 13 : weapon === 'Sanguine' ? 16 : 14;
  poly(ink, -foot, h + 1, -foot, h - 0.5, -foot + 3, f, foot - 3, f, foot, h - 0.5, foot, h + 1);
  poly(iron, -foot + 1, h, -foot + 3.5, f + 0.5, foot - 3.5, f + 0.5, foot - 1, h);
  poly(steel, -foot + 1, h, -foot + 3.5, f + 0.5, 3, f + 0.5, 0, h - 0.5, -foot + 1.5, h);
  block(pale, -foot + 3.5, f + 0.5, foot - 5, 0.5);
  block(shadow, -foot + 4, h - 1, 2 * foot - 8, 1);
}

// tools/guns/kit/parts/jovian/iron.glsl — one cobalt V, four different
// shoulders visible behind it. Keep clear of Warden's moving charge strip.
export function jovian({ poly, block, halves }: IronPlate, { weapon, width: w }: Sight) {
  const dark = 0x111321,
    shade = 0x242839,
    mid = 0x444a62,
    face = 0x858ba5,
    lip = 0xd4d9ef;
  // A red pressure pin, above a pale collar. Two blue inserts follow the V.

  if (weapon === 'Horizon') {
    poly(ink, -11, 21, -10, 12, -5, 8, -2, 4, -1, 0, 1, 0, 2, 4, 5, 8, 10, 12, 11, 21);
    poly(mid, -8, 12, -3, 6, 2, 6, 6, 12);
    poly(shade, -6, 9, -2, 5, 2, 5, 5, 9);
    block(mid, -1, 2, 2, 3);
    block(0xbb3045, -0.5, 0.5, 1, 1);
    poly(dark, -11, 12, -6, 9, 6, 9, 11, 12, 11, 20, -11, 20);
    block(face, -7, 10, 14, 2);
    block(lip, -7, 10, 10, 1);
    block(mid, -6, 13, 12, 7);
  } else {
    const bright = weapon === 'Firmament',
      narrow = weapon === 'Oracle';
    poly(ink, -9, 17, -9, 10, -3, 5, -1, 0, 1, 0, 3, 5, 9, 10, 9, 17);
    block(mid, -1, 2, 2, 3);
    block(0xbb3045, -0.5, 0.5, 1, 1);
    if (bright) {
      poly(ink, -13, 17, -11, 11, -5, 6, 5, 6, 11, 11, 13, 17);
      poly(face, -9, 10, -5, 6.5, 4, 6.5, 8, 10);
      poly(lip, -8, 10, -5, 7, -2, 7, -4, 10);
      block(face, -10, 11, 20, 3);
      block(0xf6f7f3, -9, 11, 16, 1.5);
      block(mid, -6, 14, 12, 4);
      block(face, -4, 14, 7, 2);
    } else if (narrow) {
      poly(dark, -10, 17, -8, 10, -4, 5, 4, 5, 8, 10, 10, 17);
      poly(mid, -8, 11, -4, 6, 4, 6, 8, 11);
      block(face, -4, 6, 8, 1);
      block(lip, -4, 6, 4, 0.5);
      block(ink, -5, 9, 10, 2);
      block(face, -4, 11, 8, 1);
      block(mid, -3, 13, 6, 5);
    } else {
      poly(mid, -15, 15, -8, 6, -3, 5, 3, 5, 8, 6, 15, 15);
      halves((l) => {
        poly(l ? 0xe6eee9 : 0x9dacba, 2, 6, 7, 6, 13, 13, 2, 13);
        poly(l ? 0xf8f6e9 : 0xd0dae3, 2, 6, 7, 6, 10, 9, 2, 9);
      });
      block(ink, -2, 5, 4, 8);
      block(shade, -1, 5, 2, 8);
      block(lip, -8, 13, 16, 1);
      block(face, -4, 14, 8, 3);
    }
  }
  const foot = weapon === 'Firmament' ? 30 : weapon === 'Oracle' ? 28 : 29;
  halves((l) => {
    poly(ink, 0, 17, w - 6, 2.5, w + 1, 2.5, w + 2, 4.5, w + 2, 11, foot, 31, 0, 31);
    poly(l ? mid : shade, 0, 19, w - 6, 4, w, 4, w + 1, 5.5, w + 1, 10.5, foot - 1, 29, 0, 29);
    poly(l ? 0x6c738e : mid, 0, 18, w - 6.5, 4, w, 4, w - 2.5, 6, 0, 23);
    poly(l ? lip : face, 0, 18, w - 6.5, 3.5, w, 3.5, w - 1, 5, w - 6, 5);
    poly(l ? face : lip, 2, 21, w - 3, 5.5, w, 4.5, w - 1, 6.5, 3, 22);
    poly(l ? 0x383d52 : dark, 3, 24, w - 3, 8.5, w, 7, w, 11, foot - 1, 27, 7, 27);
    poly(shade, 6, 22, w - 4, 8, w - 2, 8, w - 3, 13, 7, 27);
    poly(0x3454ec, 7, 22, w - 5, 9, w - 3.5, 10.5, w - 5, 13, 8, 25.5);
    poly(0x5981ff, 8, 22, w - 5, 9.5, w - 4.5, 10.5, 9, 23.5);
    poly(0x99c0ff, 7, 22, 12, 19, 12, 23, 9, 25);
  });
  block(dark, -foot, 27, 2 * foot, 4.5);
  block(mid, 1 - foot, 27.5, 2 * foot - 2, 3);
  block(face, 1 - foot, 27.5, 2 * foot - 2, 1);
  block(lip, 2 - foot, 27.5, 14, 0.5);
  block(shade, 4 - foot, 29.5, 2 * foot - 8, 1);
}

// tools/guns/kit/parts/saturnian/iron.glsl — common buckle, separate
// fences at the emitter stations .504, .587, .812 and .621.
export function saturnian({ poly, block, halves }: IronPlate, { weapon, width: w }: Sight) {
  const black = 0x0d1619,
    shade = 0x213033,
    mid = 0x405256,
    steel = 0x657c7b,
    high = 0xb6c6be;

  if (weapon === 'Furrow') {
    poly(ink, -10, 22, -8, 13, -4, 10, -2, 6, -1, 0, 1, 0, 2, 6, 4, 10, 8, 13, 10, 22);
    block(mid, -3, 4, 6, 6);
    block(high, -3, 5, 6, 1);
    block(shade, -6, 12, 12, 5);
    block(steel, -5, 11, 10, 1);
    halves((l) => {
      poly(black, 2.5, 5, 3.5, -2, 5, -2, 5, 6, 3, 8);
      block(l ? steel : mid, 4, -1, 0.5, 6);
      block(high, 3.5, -2, 1, 1);
    });
  } else {
    const far = weapon === 'Solstice',
      drum = weapon === 'Sickle';
    const ear = far ? 3 : drum ? 4 : 4.5,
      top = far ? -1 : drum ? -0.5 : -1.5,
      seat = far ? 4 : drum ? 6 : 5;
    const base = far ? 9 : drum ? 7 : 8;
    poly(ink, -base, 20, -base + 1, 13, -ear, seat + 2, -1, 0, 1, 0, ear, seat + 2, base - 1, 13, base, 20);
    halves((l) => {
      poly(black, ear - 2, seat, ear - 1.5, top, ear, top, ear, seat + 1, ear - 1, seat + 2);
      block(l ? steel : mid, ear - 1, top + 0.5, 0.5, seat - top);
      block(l ? high : steel, ear - 1.5, top, 1, 0.5);
    });
    block(mid, -0.5, 1, 0.5, seat - 1);
    block(steel, -0.5, 1, 0.5, 1);
    block(mid, -ear, seat, ear * 2, 1.5);
    block(high, 1 - ear, seat, ear, 0.5);
    if (far) {
      poly(mid, -6, 12, -3, 8, 3, 8, 6, 12);
      block(steel, -4, 9, 5, 1);
      block(shade, -7, 13, 14, 3);
      block(steel, -6, 13, 9, 0.5);
    } else if (drum) {
      block(shade, -3, 8, 6, 4);
      block(steel, -4, 11, 8, 1);
      block(high, -3, 11, 4, 0.5);
      block(mid, -5, 13, 10, 3);
    } else {
      poly(mid, -6, 12, -4, 8, 4, 8, 6, 12);
      block(high, -3, 9, 6, 1);
      block(shade, -6, 13, 12, 3);
      block(steel, -6, 13, 12, 0.5);
    }
  }
  halves((l) => {
    poly(ink, w - 7, 22, w - 7, -15, w - 14, -23, w - 13, -25, w - 7, -25, w + 1, -17, w + 1, 27, 0, 27, 0, 22);
    poly(l ? steel : mid, w - 6, 22, w - 6, -16, w - 12.5, -24, w - 7.5, -24, w, -16, w, 26, w - 8, 26);
    poly(
      l ? high : steel,
      w - 12.5,
      -24,
      w - 7.5,
      -24,
      w,
      -16,
      w,
      -11,
      w - 2,
      -14,
      w - 2,
      -16,
      w - 8,
      -22,
      w - 11,
      -22,
    );
    poly(l ? mid : shade, w - 12, -23, w - 8, -22, w - 2, -16, w - 2, -11, w - 6, -12, w - 6, -16);
    poly(l ? high : steel, w - 6, -15, w - 5, -14, w - 5, 20, w - 6, 21);
    block(shade, w - 5, -11, 5, 22);
    block(black, w - 4.5, -10.5, 4, 21);
    block(0x2dcca0, w - 6, -1.5, 6, 3);
    block(0x32f299, w - 6, -1.5, 4.5, 3);
    block(0xc9ffd3, w - 6, -1.5, 1, 2.5);
    block(l ? high : steel, w - 5, -12, 4, 0.5);
    poly(l ? mid : shade, w - 6, 18, w, 12, w, 25, w - 10, 25);
    poly(l ? high : steel, w - 6, 18, w - 6, 13, w - 1, 11.5, w - 3, 15);
  });
  poly(ink, -w - 1, 26, 4 - w, 20, -13, 17, 13, 17, w - 4, 20, w + 1, 26);
  poly(mid, 1 - w, 25, 5 - w, 21, -12, 18, 12, 18, w - 5, 21, w - 1, 25);
  poly(steel, 4 - w, 22, -12, 18, 9, 18, 14, 20, 10, 20, 8, 22);
  block(high, -12, 18, 22, 1);
  block(0xf3f2dc, -11, 18, 8, 0.5);
  block(shade, 3 - w, 22, w * 2 - 6, 1.5);
  block(steel, 2 - w, 24, w * 2 - 4, 1);
}
