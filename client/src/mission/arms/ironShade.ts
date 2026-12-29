// Bore-relative specular cuts and reflected colour in the four material palettes.
import { width, ink } from './ironPlate.ts';
import type { Sight } from './sights.ts';
export function shadeIron(pixels: Uint32Array, { weapon, maker, width: w, mount }: Sight): void {
  for (let i = 0; i < pixels.length; i++) {
    const c = pixels[i]!;
    if (!c || c === ink) continue;
    const x = ((i % width) - 80 + 0.5) / 2,
      y = (Math.floor(i / width) - 64 + 0.5) / 2;
    const u = Math.abs(x),
      left = x < 0;
    let k = c;
    if (maker === 'Crimson') {
      // The chamfer rolls from a cold outer face through a narrow specular streak
      // toward the cutout. The lower flange picks up the red enamel in the lip.
      if (y > mount - 54 - 3.5) {
        if (c === 0xacbdc5) k = x < -5 ? 0xfff0da : 0x9cbdce;
        else if (c === 0x5c6b78) k = x + y * 0.9 < 13 ? 0x8293a0 : 0x455868;
        else if (c === 0x303c47) k = x > 7 ? 0x17202e : 0x293d4c;
        else if (c === 0x171e26) k = x < -4 ? 0x343d48 : 0x111726;
      } else if (u < 7 && y < 15) {
        if (c === 0x5c6b78) k = y < 4 ? 0xabbfcb : 0x597081;
        if (c === 0xacbdc5) k = 0xf1f5eb;
        if (c === 0x303c47) k = left ? (x + y < 8 ? 0x9babb1 : 0x5e7282) : 0x253340;
        if (c === 0x171e26) k = x < -3 ? 0x3d4a5c : 0x111827;
      } else if (y < -2) {
        const t = u - y;
        if (c === 0xacbdc5 || c === 0x93a3af)
          k = left ? (y < -12 || y > -8 ? 0xb4c8cb : 0xf5f2df) : y < -9 ? 0xd4e4df : 0x8196a6;
        if (c === 0x8193a1 || c === 0x586876) k = left ? (y < -9 ? 0x94acb8 : 0x667f91) : y < -12 ? 0x718593 : 0x3b4d5a;
        if (c === 0x5c6b78 || c === 0x303c47)
          k = left ? (t > 28 ? 0xa0b7bf : t > 26 ? 0x607482 : 0x3f5668) : t > 28 ? 0x465668 : 0x203142;
        if (y + u * 0.7 > 10.75 && y < -2 && u > 19) k = left ? 0x664650 : 0x372333;
      } else if (y > 2) {
        if (c === 0xacbdc5) k = u > 14 || (u > 4 && u < 7) ? 0xe5ebde : 0x95adbb;
        if (c === 0x5c6b78) k = left ? (y + u > 27 ? 0x813039 : 0x526273) : u < 12 ? 0x344254 : 0x6f8493;
        if (c === 0x303c47 || c === 0x171e26) k = left ? (u + y > 25 ? 0x672939 : 0x283847) : 0x121b28;
        if (c === 0xe94b51) k = u > 15 ? 0xf9534e : u > 3 && u < 8 ? 0xff8371 : 0xc23941;
        if (c === 0xad2430) k = u > 17 ? 0xcd3d3b : 0x8c1c2e;
        if (c === 0x641925) k = left ? 0x7b2233 : 0x49192b;
      }
    } else if (weapon === 'Sentry') {
      const r = Math.hypot(x, y);
      if (r >= 10.75 && r < 15) continue;
      if (u >= 15 && y < 17) {
        // Cut shoulders and broad planes along the carry handle. The recessed
        // walls get a violet return from the lower plate.
        const slope = y + 0.85 * x;
        if (c === 0xa1b5ca || (c === 0x677c95 && y < -11 && !left))
          k = left ? (y < -11 ? 0xd4e1e8 : y < -7 ? 0x9ebbd3 : 0x5a708e) : y < -10 ? 0x8098b3 : 0x536b89;
        if (c === 0x677c95 && left)
          k = slope < -22 ? 0x91a7ba : slope < -13 ? 0x6b829d : slope < -7 ? 0x445a77 : 0x37445e;
        if (c === 0x455772)
          k = left ? (y < 0 ? 0x354868 : 0x293957) : slope < 13 ? 0x516885 : slope < 23 ? 0x334762 : 0x23314b;
        if (c === 0x26354c) k = y < -4 ? 0x243650 : 0x151f35;
        if (c === 0x10192b) k = 0x101624;
        if (u > 23 && left && y > -9 && y < 9) k = y < 2 ? 0xa1b6c9 : 0x7287a0;
        if (left && y < -14 && u < 20) k = 0xf1f5f1;
        if (u > 17 && u < 23 && y >= -5 && y < -4.5) k = left ? 0xb5c7d6 : 0x637b96;
        if (y > 13 && u < 19 && u + y > 31) k = left ? 0x514f6d : 0x363552;
      } else if (y >= 14) {
        if (c === 0x455772)
          k = y < 17 ? (x < -7 ? 0x657a99 : 0x293a56) : x < -12 ? 0x7689a6 : x < -1 ? 0x526583 : 0x34415d;
        if (c === 0x10192b) k = 0x0d1423;
        if (c === 0xa1b5ca) k = x < -14 ? 0xe1edf2 : 0x95abc2;
      } else if (r < 10.75) {
        if (c === 0x455772) k = left ? (y > 6.5 ? 0x53627b : 0x5e7591) : 0x283852;
        if (c === 0x677c95) k = left ? 0x8097b1 : 0x506584;
        if (c === 0xa1b5ca) k = 0xdce7ed;
      }
    } else if (maker === 'Jovian') {
      // A diagonal cut across each broad shoulder, with two widths of bevel.
      const b = u * 0.54 + y;
      if (y >= 27) {
        if (c === 0x444a62) k = x < -15 ? 0x626883 : x < -3 ? 0x494f68 : 0x282f44;
        if (c === 0xd4d9ef) k = 0xf5f1eb;
        if (c === 0x858ba5) k = x < 0 ? 0x8e9cbc : 0x565f7c;
        if (c === 0x242839) k = 0x16192b;
      } else if ((b >= 17.5 && u > 1) || y > 19) {
        if (c === 0x6c738e || c === 0x444a62)
          k = left
            ? u > 24
              ? 0xa4abc2
              : u > 13
                ? 0x737e9d
                : 0x494e68
            : u > 27
              ? 0x78839f
              : u > 10
                ? 0x434963
                : 0x353850;
        if (c === 0xd4d9ef) k = u > 24 || (u > 9 && u < 15 && left) ? 0xf8f6e9 : 0xb7c1da;
        if (c === 0x858ba5) k = left ? (u > 14 ? 0xb2bcd5 : 0x7d8aa7) : u > 20 ? 0xbac3dd : 0x777e96;
        if (c === 0x383d52 || c === 0x111321)
          k = left
            ? y - 0.4 * u < 8
              ? 0x444f73
              : y - 0.4 * u < 15
                ? 0x2e3550
                : 0x20253b
            : y - 0.4 * u < 6
              ? 0x252b47
              : 0x111526;
        if (c === 0x242839) k = b > 28.5 ? (left ? 0x2d437f : 0x1c295b) : 0x13204a;
        if (c === 0x3454ec) k = u < 16 ? 0x4a75ff : u > 26 ? 0x1c3cd0 : 0x2a50f4;
        if (c === 0x5981ff) k = u < 17 ? 0xa9d7ff : 0x6595ff;
        if (c === 0x99c0ff) k = u < 10 ? 0xd2efff : 0x81b2ff;
        if (c === 0x444a62 && y > 24) k = 0x303550;
      } else {
        if (c === 0x242839 || c === 0x444a62) k = x + 0.45 * y < 3 ? 0x525b79 : 0x191f34;
        if (c === 0xd4d9ef) k = x < -2 ? 0xf6f7f3 : 0x9ba7c4;
        if (c === 0x858ba5) k = x < -2 ? 0x8b99b5 : 0x535c7a;
      }
    } else if (maker === 'Saturnian') {
      if ((u < w - 7 && y < -10) || (u >= w - 7 && y < 18)) {
        if (y < -11) {
          if (c === 0xb6c6be) k = y < -20 ? 0xfaffdd : 0xaeccc2;
          if (c === 0x657c7b) k = left ? (y < -16 ? 0x809995 : 0x587574) : y < -19 ? 0xa0b5ae : 0x5d7976;
          if (c === 0x405256 || c === 0x213033) k = left ? (y < -19 ? 0x546e70 : 0x2e484e) : 0x192a32;
          if (y < -22 && u > w - 11 && u < w - 8) k = left ? 0xe6e8d2 : 0x91a8a1;
        } else {
          if (c === 0x0d1619) k = Math.abs(y) < 3.5 ? 0x114139 : y < -7 ? 0x101e22 : 0x091317;
          if (c === 0x213033) k = Math.abs(y) < 4 ? 0x286752 : 0x273c40;
          if (c === 0x657c7b || c === 0xb6c6be)
            k = left ? (y < -6 ? 0xd3e4cf : y < 5 ? 0x80a19a : 0x5e827f) : y < 5 ? 0x557477 : 0x385458;
          if (c === 0x405256) k = left ? (y < 13 ? 0x425c60 : 0x2d4249) : 0x1a2c33;
          if (y > 11 && u + y < 34 && c === 0xb6c6be) k = 0xbad1c4;
          if (c === 0x32f299 && u < w - 4) k = 0x72ffc6;
        }
      } else if (y >= 17) {
        const b = x + 0.95 * (y - 20);
        if (c === 0xb6c6be) k = x < 0 ? 0xe5ebdc : 0x9eb8ac;
        if (c === 0x657c7b) k = b < -6 ? 0x8ca59e : b < 5 ? 0x617f7c : 0x3b5359;
        if (c === 0x405256) k = b < -11 ? 0x5b7472 : b < 2 ? 0x395558 : 0x1d3339;
        if (c === 0x213033) k = x < -12 ? 0x395355 : 0x142732;
      } else {
        if (c === 0x405256) k = left ? 0x4d666a : 0x1f3237;
        if (c === 0xb6c6be) k = left ? 0xd0e3d5 : 0x8baaa1;
        if (c === 0x213033) k = x < -3 ? 0x354d51 : 0x11232b;
      }
    }

    pixels[i] = k;
  }
}
