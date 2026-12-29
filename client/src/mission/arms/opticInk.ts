// Use the source materials to separate the finish from optical coatings,
// then skin the housing once, after the bevels have caught the light.
import type { WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';
import { metalTones } from './reloadLight.ts';
import { shotTones } from './weaponPixels.ts';

const rgba = (c: number) => (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >>> 16)) >>> 0;
const colours = (row: string) => row.split(' ').map((hex) => rgba(parseInt(hex, 16)));
const metal = [
  colours('050711 0b0e19 141d30 232e46 394962 626f89 c1cdd8 f3f5f9'),
  colours('040612 090d19 11192b 1c2539 323b54 4f5c78 96a5bc ece7da'),
  colours('03050d 080b15 101422 1c2032 272e41 414c66 61738b acb9ca'),
];
const enamel = new Map<number, number>();
const returnLight = new Map<number, number>();
function coating(source: string, reflected: string) {
  const key = colours(source);
  const value = colours(reflected);
  for (let i = 0; i < 2; i++) returnLight.set(key[i]!, value[i]!);
  for (let i = 2; i < key.length; i++) enamel.set(key[i]!, value[i]!);
}
// Steel 1 and 2, then the coloured gasket and its reflected bands, in the
// same eight steps as the kit's finish.js and skin.js.
coating(
  '15191e 272e34 021712 063428 065638 008650 09c472 32ef91 89ffc4 e1fff2',
  '091d20 143635 03201c 084232 076243 009565 00d17e 25f69a 86ffd0 eeffe0',
);
coating(
  '171d25 2d363f 230d16 43121c 641622 96222c c6393d ff554a ffa290 ffe9dc',
  '2c0f1b 491522 220c18 410f1c 66142b 9f2536 df3b39 ff6550 ffa06a fff0c4',
);
coating(
  '1b1e2b 303345 070d32 0b186c 142cad 1e3feb 355dff 587fff 89b9ff e1f7ff',
  '091533 102260 081035 0a1c75 0e30b2 104af4 2262ff 469cff 82dfff d8fbff',
);
coating(
  '0e131d 1a2231 1e1a31 281f40 342c52 493b65 675284 8f76ab b39bc9 e6dbf0',
  '0b1024 181735 16132e 271943 392356 553069 865599 bd79bd e2a9d8 ffe2ed',
);

const ramps = metalTones();
const ivory = rgba(0xe4e9ee);
const flare = rgba(0xfcfcff);
const shoulder = rgba(0x9caebe);

export function housingTone(material: number, level: number) {
  return metal[material]![level]!;
}

/** Preserve the model's cuts, depth and silhouette. Only an uninterrupted
 * bright ledge can take a glint. The stroke starts on the lit side, narrows
 * to a half-texel and ends before the next corner or screw. */
export function inkHousing(
  pixels: Uint32Array,
  source: Uint32Array,
  w: number,
  closed: boolean,
  finish?: WeaponSkin,
  shotAge = 74,
) {
  const steps = new Uint8Array(source.length);
  const housing = new Uint8Array(source.length);
  const fired = shotAge < 74 ? shotTones(shotAge) : undefined;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c >>> 24 !== 255) continue;
    const tone = ramps.get(c);
    if (!tone) {
      const trim = enamel.get(c);
      if (trim) pixels[i] = trim;
      else {
        // A flash can move a known face off the factory ramp. Its colour
        // already includes the light of that exposure.
        const lit = fired?.get(c);
        if (lit && (!closed || lit.metal !== 0)) housing[i] = 1;
      }
      continue;
    }
    const { material, level } = tone;
    // In the opaque off-axis views the kit reuses steel for the reflection,
    // right up to step 6 in Longwatch. Only plate and polymer can be painted
    // unambiguously there. Aimed and transmissive glass have separate masks.
    if (!closed || material !== 0) housing[i] = 1;
    // Leave the shared contact shadow, perimeter ink and dark fasteners alone.
    if (!level) continue;
    const glass = closed && returnLight.get(c);
    if (glass) {
      pixels[i] = glass;
      continue;
    }
    steps[i] = level;
    pixels[i] = housingTone(material, level);
  }
  const h = source.length / w;
  function stroke(i: number, along: number, across: number, limit: number) {
    const value = steps[i]!;
    const follows = (j: number) => steps[j] === value && (steps[j - across] ?? 0) <= value - 2;
    if (follows(i - along)) return;
    let length = 1;
    while (length < limit && follows(i + along * length)) length++;
    if (length < 6) return;
    const start = length > 14 ? 2 : 0;
    const span = Math.min(13, Math.ceil(0.68 * length));
    for (let n = 0; n < span; n++) {
      const p = i + (n + start) * along;
      const hot = n < span / 2;
      pixels[p] = hot ? (value >= 5 && n < 2 ? flare : ivory) : shoulder;
      if (hot && span >= 5 && steps[p + across] === value) pixels[p + across] = n < 2 ? ivory : shoulder;
    }
  }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const level = steps[i]!;
      if (level < 4) continue;
      if (steps[i - w]! <= level - 2) {
        stroke(i, 1, w, w - 1 - x);
        if (steps[i - 1] !== level) stroke(i, w - 1, w, Math.min(x, h - 1 - y));
      }
      if (steps[i - 1]! <= level - 2) stroke(i, w, 1, h - 1 - y);
    }
  // A rolled scope still needs the curved break between its front ring
  // and the tube. The coating never enters this mask. Light only continuous
  // upper/left shoulders with a solid inner face and a dark outer return.
  if (source !== pixels) {
    const raised = (i: number) => housing[i] && steps[i]! >= 1 && steps[i]! <= 3;
    const rim = (i: number) => raised(i) && (!steps[i - w] || !steps[i - 1]) && steps[i + w] && steps[i + 1];
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++) {
        const i = y * w + x;
        if (!rim(i)) continue;
        const lr = Number(!!rim(i - 1)) + Number(!!rim(i - w - 1)) + Number(!!rim(i + w - 1));
        const ud = Number(!!rim(i - w)) + Number(!!rim(i - w + 1));
        if (!lr && !ud) continue;
        const level = Math.min(5, steps[i]! + 2);
        pixels[i] = housingTone(1, level);
        if (raised(i + w + 1) && steps[i + w + 1] === steps[i]) pixels[i + w + 1] = housingTone(1, level - 1);
      }
  }
  // The corners of a box optic catch the key where two long, straight
  // returns meet. Use the actual aperture at this exposure. A round lens,
  // hidden side or short rail has no such junction.
  if (source !== pixels) corners(pixels, source, steps, housing, w);
  if (finish) {
    const cache = new Map<number, number>();
    for (let i = 0; i < pixels.length; i++) {
      if (!housing[i]) continue;
      const colour = pixels[i]!;
      let paint = cache.get(colour);
      if (paint === undefined) {
        paint = skinned(colour, finish);
        cache.set(colour, paint);
      }
      pixels[i] = paint;
    }
  }
  return housing;
}

// Find the two straight inside edges of a box optic. A chamfer leaves a
// small gap where they would meet. Stop if a turn or hand hides the frame.
function corners(pixels: Uint32Array, source: Uint32Array, steps: Uint8Array, housing: Uint8Array, w: number) {
  const h = pixels.length / w;
  if (w < 28 || h < 24) return;
  const glass = (i: number) =>
    !housing[i] && !!source[i] && (source[i]! >>> 24 < 255 || enamel.has(source[i]!) || returnLight.has(source[i]!));
  let width = 0,
    l = 0,
    r = 0;
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) {
      run = glass(y * w + x) ? run + 1 : 0;
      if (run <= width) continue;
      width = run;
      l = x - run + 1;
      r = x;
    }
  }
  if (width < 16 || l < 3 || r > w - 4) return;
  let top = h,
    bottom = -1;
  const mid = (l + r) >> 1;
  for (let y = 0; y < h; y++)
    if (glass(y * w + mid)) {
      top = Math.min(top, y);
      bottom = y;
    }
  if (bottom - top < 16 || top < 3 || bottom > h - 4) return;
  for (const x of [l, r]) {
    let edge = 0;
    for (let y = top; y <= bottom; y++) if (glass(y * w + x)) edge++;
    if (edge < (bottom - top + 1) * 0.6) continue;
    const dx = x === l ? 1 : -1;
    for (const y of [top, bottom]) {
      const dy = y === top ? 1 : -1;
      // Key, silver lip and a dark return, on metal only.
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const q = (y + dy * (b - 1)) * w + x + dx * (a - 1);
          if (!housing[q] || !steps[q]) continue;
          const d = a * a + b * b;
          if (d > 5) continue;
          const side = a * dx + b * dy;
          pixels[q] =
            d === 0
              ? metal[0]![0]!
              : d <= 2 && side < 0
                ? flare
                : side <= 0
                  ? ivory
                  : d <= 2
                    ? shoulder
                    : metal[1]![2]!;
        }
    }
  }
}
