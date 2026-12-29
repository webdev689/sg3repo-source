// Dorset's stock sights in tools/guns/guns/{sentry,barrage,breacher}/solid.glsl.
// The ring belongs to the front post on Barrage and the receiver on the others.
import { ink, type IronPlate } from './ironPlate.ts';
import type { Sight } from './sights.ts';

// Opposite bevels catch the same light. Measure the specular cuts in the
// coordinate system of Sentry's peep for all three rim thicknesses.
function rim({ block }: IronPlate, inner: number, outer: number) {
  const n = 2 * outer;
  for (let row = -n; row < n; row++)
    for (let col = -n; col < n; col++) {
      const d = Math.hypot(col + 0.5, row + 0.5) / 2;
      if (d < inner || d >= outer) continue;
      const r = 10.75 + (4.25 * (d - inner)) / (outer - inner);
      let k = ink;
      if (r >= 11.5 && r < 14.5) {
        const scale = 15 / outer,
          x = (col + 0.5) * 0.5 * scale,
          y = (row + 0.5) * 0.5 * scale;
        const left = x < 0,
          spec = x - y * 0.68,
          glow = -(x + y * 0.9) / 15;
        if (r >= 13.5) k = left ? (y < -6 ? 0xd2e4f4 : y < 4 ? 0x95acc5 : 0x4d6380) : y < -10 ? 0x9db3c8 : 0x3a4a64;
        else if (r < 12.5) k = left ? (y > 5 ? 0x70839c : 0x1e293c) : y > 6 ? 0xdef1ff : y > -2 ? 0x90a9c4 : 0x20293c;
        else
          k = left
            ? y < -6
              ? 0x8ca0b7
              : y < 3
                ? 0x586e89
                : 0x293b56
            : y < -7
              ? 0x5b708b
              : y > 8
                ? 0x3a4967
                : 0x1a263b;
        if (((x + y < -14 && r > 13) || (x + y > 11 && r < 12.5)) && spec > -4 && spec < 1) k = 0xf1f4ec;
        if (r < 12.5 && r >= 11.5 && glow >= -0.3) k = 0x101727;
      }
      block(k, col / 2, row / 2, 0.5, 0.5);
    }
}

export function dorset(plate: IronPlate, { weapon, width }: Sight) {
  const { poly, block, halves } = plate;
  if (weapon === 'Barrage') {
    // Its two original ladder uprights, slide and violet inlay straddle the
    // cut in the R7 receiver. Only the stalk and its ring rise in between.
    poly(ink, -6, 16, -6, 14, -3.5, 10, -2, 9, -2, 5, 2, 5, 2, 9, 3.5, 10, 6, 14, 6, 16, 3, 18, -3, 18);
    poly(0x283852, -5, 14, -3, 11, 3, 11, 5, 14, 3, 16, -3, 16);
    poly(0x637b96, -5, 14, -3, 11, 2, 11, -1, 14, -4, 15);
    block(0xa1b6c9, -3, 10.5, 4, 0.5);
    block(0x293957, -1, 5, 2, 5);
    block(0x7d92b2, -1, 6, 1, 3);
    block(ink, -1, 0, 2, 6);
    block(0x526583, -0.5, 1, 1, 5);
    block(0x9ebbd3, -0.5, 1, 0.5, 2);
    rim(plate, width - 1.5, width + 1);
    return;
  }
  if (weapon === 'Breacher') {
    // Short plain blade, thin ghost ring and bevelled shoe. Its violet glass
    // stays on the receiver below the shoe.
    poly(ink, -5.5, 16, -5, 12, -1.5, 9, -1, 0, 1, 0, 1.5, 9, 5, 12, 5.5, 16);
    poly(0x283852, -4.5, 14, -4, 12, -1, 10, 1, 10, 4, 12, 4, 14);
    block(0x637b96, -1, 2, 1, 7);
    block(0xd4e1e8, -0.5, 1, 0.5, 3);
    block(0x516885, -2, 10, 4, 1);
    rim(plate, width, width + 5);
    poly(ink, -12, 20, -10.5, 15, 10.5, 15, 12, 20, 10.5, 22, -11, 22);
    poly(0x293957, -10, 20, -9.5, 16, 9.5, 16, 10, 20, 4, 21, -10, 21);
    poly(0x586e89, -10, 19, -9, 16, 8, 16, 4, 18, -7, 20, -10, 20);
    block(0x95acc5, -9.5, 16, 19, 1);
    block(0xe1edf2, -8, 16, 10, 0.5);
    block(0x101624, -9, 20, 16, 1);
    return;
  }
  const dark = 0x10192b,
    shade = 0x26354c,
    mid = 0x455772,
    face = 0x677c95,
    lip = 0xa1b5ca;
  // A narrow fork and the carry handle's cheeks, windage wheel to the right.
  poly(ink, -5.5, 13, -5.5, 5.5, -2, 5.5, -1, 0, 1, 0, 2, 5.5, 5.5, 5.5, 5.5, 13);
  block(mid, -4, 6, 8, 5);
  block(lip, -4, 6, 5, 0.5);
  block(0x73869e, -4, 6.5, 5, 0.5);
  block(face, -0.5, 0.5, 0.5, 5);
  halves((l) => {
    poly(ink, 3, 6, 5.5, -1.5, 7, -1.5, 6, 8, 4, 9);
    poly(l ? face : mid, 4.5, 6, 5.5, -1, 6, -1, 5.5, 6);
    block(l ? lip : face, 5.5, -1.5, 1.5, 0.5);
  });
  poly(ink, 18, -7, 24, -7, 27, -4, 27, 3, 24, 6, 18, 6);
  poly(mid, 22, -6, 24, -6, 26, -4, 26, 3, 24, 5, 22, 4);
  for (let y = -4; y < 4; y += 2) block(dark, 23, y, 3, 1);
  halves((l) => {
    poly(ink, 12, 12, 15, 7, 15, -11, 18, -16, 21.5, -16, 25, -10, 25, 20, 0, 20, 0, 12);
    poly(l ? mid : shade, 16, -10, 19, -15, 21, -15, 24, -10, 24, 19, 0, 19, 0, 15, 14, 15, 16, 10);
    poly(l ? face : mid, 17, -9, 19, -14, 21, -14, 24, -9, 24, 19, 20, 19, 20, 11, 17, 8);
    poly(l ? lip : face, 16, -10, 18.5, -15, 21, -15, 23.5, -10, 21, -12, 19, -12, 17, -7, 17, 8, 16, 10);
    block(dark, 17, -6, 6, 0.5);
    block(l ? 0x3b4a5f : 0x2a374e, 17, -5.5, 6, 0.5);
    poly(dark, 14, 7, 16, 6, 16, 14, 10, 17, 0, 17, 0, 11);
  });
  poly(ink, -14, 17, -12, 12, 12, 12, 14, 17);
  block(mid, -11, 14, 22, 2.5);
  block(face, -10.5, 14, 13, 0.5);
  block(lip, -22, 17, 27, 0.5);
  block(mid, -21.5, 17.5, 43, 2);

  rim(plate, width - 0.25, width + 4);
  halves(() => {
    block(0x101727, 11, -1, 3, 2);
    block(0xbba6da, 11, -0.5, 2.5, 1);
  });
}
