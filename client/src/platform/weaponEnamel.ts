import type { WeaponSkin } from '../../../shared/armory.ts';
import { skinned } from './armory.ts';

// These are keys into the shipped sheets. The test checks every key and its
// reflected colour against the gun kit's finish, skin and finishLight sources.
export const materials = [
  '05060b 0e131d 1a2231 2a3546 435064 68768a a0a9b4 e0e4ec',
  '06080e 111827 1d283b 2c3a51 43546d 677a91 9fabb7 e2e7ef',
  '050609 0c0f16 151a23 212935 333d4b 4e5a69 7c8893 bfc4c4',
  '070b10 171d25 2d363f 434e59 65717a 89959b b8c1c2 e6edeb',
  '06080e 10141a 1b232c 2b353e 434f5b 64717c 98a6b0 dbe0e4',
  '05060a 0a1018 131923 1d2631 2c3741 435055 7c8786 adbbc3',
  '090b13 1b1e2b 303345 46495d 626679 87899c b3b6c6 e8eafa',
  '060711 101321 1a1d2b 282c3d 3d4358 606982 939fb6 d8def0',
  '04060c 090c14 111521 1b2030 282e41 464d62 727d94 aeb7cb',
  '06090c 15191e 272e34 414a51 65737a 92a0a3 c0cccb f5f6e8',
  '06090b 0e1419 1b232a 2b373e 435357 677b7b 99b1ac d8e2d8',
  '06080a 101517 171f23 22292c 303d41 485759 71817e a6b1a8',
];

// Three materials in each workshop, ordered like the kit: steel, painted
// metal and grip. These are display colours. The bake's material keys stay
// independent so a finish cannot change the placement of a specular.
function swatch(hex: string) {
  return hex.split(' ').map((value) => {
    const n = Number.parseInt(value, 16);
    return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >>> 16)) >>> 0;
  });
}
const paint = [
  // Blue-black bluing and a slightly violet turn on Dorset's top planes.
  '050713 0c1123 1a243f 304369 4c6188 8198bd c5d4ea f2f6ff',
  '040710 0d1121 18243b 2a3857 415579 657ba0 a8bddf e0eaf6',
  '040610 0a0e1c 131d30 202b40 34445d 52617a 879bb7 c7d1df',
  // Blued steel and charcoal lacquer. The vent itself casts red light.
  '060813 101521 1d2632 323c4a 505a6e 818e9c c4d1da f2f6fb',
  '060610 0c101b 1a202f 2b3341 404a5d 646f82 a6b5c6 dde6ed',
  '040611 0c0f18 171c25 232937 30384b 455069 727f91 b8c3d1',
  // Cobalt cooler on the return, with a cool white ceramic lip.
  '050717 0b1022 14213d 26375b 415a86 7088b6 b6ceef f3f8ff',
  '050615 090e22 111a35 1c284c 31477d 536fac 99b3df e3edff',
  '040613 090d1c 11172b 1b243b 303a58 465777 7889b2 bac6e2',
  // Saturnian steel has grey high faces and jade reflected from the vents.
  '050a11 0a1620 132933 203e3f 356055 5d8e77 abc9ae f1f6ee',
  '04090c 0a141c 0d2627 124036 1e5e44 3c7855 8ebe84 e0edd6',
  '050811 0d121c 151e2b 222e3b 30414e 415863 6f8891 aabbb8',
].map(swatch);
// The stripe is light reflected along the shoulder, never a new decal.
export const reflectedMetal = [
  '524b87 8965a9 c188d1 eaaff4 fff2fe',
  '522740 9f4456 d55b67 ff917f ffb5b6',
  '223d7c 2b5fe4 3994ff 86daff dcffff',
  '386e48 89b470 f0c881 ffdf9e fff9e7',
].map(swatch);
export function enamel(row: number, level: number) {
  const ramp = paint[row]!;
  const metal = row % 3;
  return {
    maker: Math.floor(row / 3),
    metal,
    level,
    colour: ramp[level]!,
    deep: ramp[Math.max(1, level - 1)]!,
    recess: middle(ramp[0]!, ramp[1]!),
    glint: ramp[Math.min(7, level + 1)]!,
    // The colour belongs to this surface. A steel edge cannot flash brass.
    spark: ramp[Math.min(7, level + 2)]!,
  };
}

// The side profiles and indexed actors use the kit's half steps as well.
// Keys are 32-bit RGBA with red in the low byte. Copy unrecognised colours
// and partial coverage verbatim, including glass, vents and charge lights.
function middle(a: number, b: number) {
  const channel = (k: number) => Math.round((((a >>> k) & 255) + ((b >>> k) & 255)) / 2);
  return (0xff000000 | channel(0) | (channel(8) << 8) | (channel(16) << 16)) >>> 0;
}
const metal = new Map<number, number>();
for (const [row, hex] of materials.entries()) {
  const keys = swatch(hex),
    values = paint[row]!;
  for (let i = 0; i < 7; i++) metal.set(middle(keys[i]!, keys[i + 1]!), middle(values[i]!, values[i + 1]!));
}
for (const [row, hex] of materials.entries()) swatch(hex).forEach((key, i) => metal.set(key, paint[row]![i]!));
export function metalKeys(row: number) {
  const keys = swatch(materials[row]!);
  return [...keys, ...keys.slice(1).map((b, i) => middle(keys[i]!, b))];
}

const painted = new Set(metal.values());
/** Already enameled HUD images can be reused across finishes. */
export function finishMetal(colour: number, finish: WeaponSkin, x = 0, y = 0, step = 0) {
  return painted.has(colour >>> 0) ? skinned(colour, finish, x, y, step) >>> 0 : colour;
}

/** Resolve keys in the original image, before a finish can merge them.
 * Masked lights, trim, glass and transparent edges pass through unchanged. */
export function metalColour(colour: number, finish?: WeaponSkin, x = 0, y = 0, step = 0) {
  const ink = metal.get(colour >>> 0);
  return ink === undefined ? colour : finish ? skinned(ink, finish, x, y, step) >>> 0 : ink;
}

/** Only pass owned, newly decoded weapon side views. Reuse the readback
 * canvas across the full and half-size icons. */
let scratch: OffscreenCanvasRenderingContext2D | undefined;
export function enamelPicture(src: ImageBitmap, finish?: WeaponSkin): ImageBitmap {
  const { width: w, height: h } = src;
  if (!(w >= 3 && h >= 3) || typeof OffscreenCanvas === 'undefined') return src;
  if (!scratch || scratch.canvas.width < w || scratch.canvas.height < h) {
    const canvas = new OffscreenCanvas(Math.max(w, 128), Math.max(h, 56));
    scratch = canvas.getContext('2d', { willReadFrequently: true }) ?? undefined;
  }
  if (!scratch) return src;
  const context = scratch;
  context.clearRect(0, 0, w, h);
  context.drawImage(src, 0, 0);
  const frame = context.getImageData(0, 0, w, h);
  const pixels = new Uint32Array(frame.data.buffer);
  let changed = false;
  for (let i = 0; i < pixels.length; i++) {
    const colour = metalColour(pixels[i]!, finish, i % w, Math.floor(i / w));
    if (pixels[i] !== colour) {
      changed = true;
      pixels[i] = colour;
    }
  }
  if (!changed) return src;
  const target = new OffscreenCanvas(w, h);
  const ctx = target.getContext('2d');
  if (!ctx) return src;
  ctx.putImageData(frame, 0, 0);
  const painted = target.transferToImageBitmap();
  src.close();
  return painted;
}
