// The baked directions drive both the base colour and the short pixel highlights.
// Only a weapon body enters here, before any live details are drawn.
import type { WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';
import { clusterPlates, lightInlays } from './weaponFacets.ts';
import { cutBevels } from './weaponBevels.ts';
import { enamel, reflectedMetal } from '../../platform/weaponEnamel.ts';
import { reflection, type Catch } from './receiverLight.ts';
import { metalTones } from './reloadLight.ts';

const half = (a: number, b: number) => ((a & b) + (((a ^ b) & 0xfefefefe) >>> 1)) >>> 0;
type Exposure = 'ready' | 'reload' | 'aim';
type Face = ReturnType<typeof enamel>;
const ready = new Map<number, Face>();
const reload = new Map<number, Face>();
for (const [key, tone] of metalTones()) {
  const face = enamel(tone.row, tone.level);
  ready.set(tone.flat, face);
  reload.set(key, face);
}
// The heavy sheet stores sixteen shades per material, with a half step
// between the same original eight. Keep the control and lamp ramps intact.
type Rgb = readonly [number, number, number];
export function bodyRamp(row: Rgb[]): Rgb[] {
  const values = row
    .filter((_, i) => !(i & 1))
    .map(([r, g, b]) => reload.get((0xff000000 | r | (g << 8) | (b << 16)) >>> 0));
  if (values.length !== 8 || !values.every((tone, i) => tone?.level === i)) return row;
  return row.map((_, i): Rgb => {
    const a = values[i >> 1]!.colour;
    const b = values[(i + 1) >> 1]?.colour ?? a;
    const channel = (k: number) => Math.round((((a >>> k) & 255) + ((b >>> k) & 255)) / 2);
    return [channel(0), channel(8), channel(16)];
  });
}

// The gun kit stores four bands of reflected muzzle light. Match their exact
// colour keys at each exposure (stack.js shine, readyArt.cjs exposure).
// Preserve the light on the new finish, even as the pistol rolls.
const lamps = [
  [0.065, 0.67, 0.32],
  [0.74, 0.11, 0.08],
  [0.08, 0.38, 0.68],
  [0.58, 0.29, 0.07],
] as const;
const exposures = new Map<number, Map<number, Face>>();
function fired(age: number, base: Map<number, Face>) {
  const id = base === ready ? age : base === reload ? age + 1000 : age + 2000;
  const known = exposures.get(id);
  if (known) return known;
  const tones = new Map(base);
  const litSample = new Uint8ClampedArray(3);
  const strength = Math.max(0, 1 - age / 74);
  for (const [c, face] of base) {
    if (!face.level) continue;
    const peak = Math.max(c & 255, (c >>> 8) & 255, (c >>> 16) & 255);
    const gain = Math.min(1, Math.max(0, (peak - 16) / 104));
    for (const tint of lamps)
      for (let band = 1; band <= 4; band++) {
        const channel = (rgb: number, k: number) => {
          const base = (rgb >>> (8 * k)) & 255;
          litSample[k] = base + Math.max(0, 254 - base) * ((band / 4) * gain) * tint[k]!;
          return Math.round(base * (1 - strength) + litSample[k]! * strength);
        };
        const reflect = (rgb: number) =>
          (0xff000000 | channel(rgb, 0) | (channel(rgb, 1) << 8) | (channel(rgb, 2) << 16)) >>> 0;
        const key = reflect(c);
        if (!tones.has(key))
          tones.set(key, {
            ...face,
            colour: reflect(face.colour),
            glint: reflect(face.glint),
            deep: reflect(face.deep),
            spark: reflect(face.spark),
          });
      }
  }
  exposures.set(id, tones);
  return tones;
}

// The articulated steel hand is a separate layer. Use its eight authored
// levels (hand.js uses the even indices) and the same four reflected flash
// bands. No skin colour, flesh tone, contact or motion data enters this map.
const knuckles = new Map<number, Face>();
const graphite = [0x060812, 0x0f121b, 0x191d27, 0x2b303a, 0x434852, 0x6b707b, 0xa3a5aa, 0xdfdcd9];
const steel = [0x10131a, 0x202731, 0x313947, 0x47505f, 0x636e7e, 0x85919f, 0xaab6c2, 0xd2dce5];
const packed = (n: number) => (0xff000000 | (n >>> 16) | (n & 0xff00) | ((n & 255) << 16)) >>> 0;
for (const [i, c] of steel.entries()) knuckles.set(packed(c), { ...enamel(2, i), colour: packed(graphite[i]!) });

export function steelHand(rgba: Uint8ClampedArray, age: number) {
  const table = age < 74 ? fired(age, knuckles) : knuckles;
  const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
  for (let i = 0; i < pixels.length; i++) {
    const face = table.get(pixels[i]!);
    if (face) pixels[i] = face.colour;
  }
}

/** The fittings use native keys, even against the double-resolution receiver. */
export function shotTones(age: number) {
  return age < 74 ? fired(age, reload) : reload;
}

/** Only body sprites enter this path. The R8 ready layer has bounced light
 * baked in. A moving part uses the original material keys. Match both before
 * applying the selected finish, so paint cannot merge two material keys. */
export function weaponPixels(
  data: Uint8ClampedArray,
  w: number,
  exposure: Exposure,
  finish?: WeaponSkin,
  protectedMask?: Uint8Array,
  shotAge = 74,
  mark?: Catch,
) {
  const base = exposure === 'ready' ? ready : reload;
  const table = shotAge < 74 ? fired(shotAge, base) : base;
  const dst = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const src = dst.slice();
  const keys = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (!c) continue;
    const x = i % w,
      y = Math.floor(i / w);
    const tone = protectedMask?.[(y >> 1) * (w >> 1) + (x >> 1)] ? undefined : table.get(c);
    let light = c;
    if (tone) {
      keys[i] = ((tone.metal + 1) << 3) | tone.level;
      light = tone.colour;
      // Deep ink belongs at a silhouette. Internal cut lines take the shadow
      // colour of their material, keeping the joins legible in a dark room.
      if (!tone.level && x && x < w - 1 && src[i - 1] && src[i + 1] && src[i - w] && src[i + w]) light = tone.recess;
      if (tone.level >= 5 && x && x < w - 1) {
        // Keep a connected bevel. A lone hot sample surrounded by a single
        // uninterrupted face is a raster spike and inherits that face.
        const other = src[i - 1]!;
        if (other === src[i + 1] && other === src[i - w] && other === src[i + w]) {
          const plane = table.get(other);
          if (plane && plane.metal === tone.metal && plane.level >= 2 && plane.level + 2 <= tone.level)
            light = plane.colour;
        }
      }
    }
    dst[i] = light;
  }
  // Resolve the depth bake's one-step grazing-angle chatter before picking bevels.
  clusterPlates(src, dst, keys, w);
  lightInlays(src, dst, w, protectedMask);
  const cuts = cutBevels(keys, w);
  const beam = mark ? reflection(keys, w, mark) : undefined;
  const colours = new Map<number, number>();
  for (let i = 0; i < dst.length; i++) {
    let light = dst[i]!;
    if (!keys[i] || (!finish && !cuts[i] && !beam?.[i])) continue;
    const cut = cuts[i]!;
    if (cut === 1 || cut === 2) light = table.get(src[i + (cut === 1 ? 1 : -1)]!)!.colour;
    if (cut >= 3) {
      const face = table.get(src[i]!)!;
      const top = face.glint;
      // Average the channels independently on the dim end of the highlight.
      light = cut === 6 ? half(light, face.deep) : cut === 5 ? face.spark : cut === 4 ? top : half(light, top);
    }
    const band = beam?.[i];
    if (band) {
      const face = table.get(src[i]!)!;
      if (band >= 6) {
        const silver = band === 8 ? 0xfff1f7fc : band === 7 ? 0xffdae0e8 : 0xffabb9c5;
        light = band === 8 ? silver : half(face.glint, silver);
      } else if (face.level < 6 || band > 2) {
        const peak = reflectedMetal[face.maker]![band - 1]!;
        light = band === 1 ? half(light, peak) : peak;
      }
    }
    if (finish) {
      let painted = colours.get(light);
      if (painted === undefined) {
        painted = skinned(light, finish);
        colours.set(light, painted);
      }
      light = painted;
    }
    dst[i] = light;
  }
}
