// The kit separates the whole aimed attachment, including its shoe, from the receiver.
// Keep that projection and the maker's range marks. Only its centre is interchangeable.
import { isMovingSkin, type WeaponSkin } from '../../../../shared/armory.ts';
import { coatSight, finishFilm, type Film } from './finishFilm.ts';
import { wrapMap } from '../keel/ink.ts';
import { SHADE } from './fieldFinish.ts';
import type { Firearm, GunAtlas } from './firearmAtlas.ts';
import { refineReady } from './readyEdges.ts';
import { inkHousing } from './opticInk.ts';
import type { Pen } from './reflex.ts';
import type { Sight } from './sights.ts';

export interface OpticPlate {
  frame: OffscreenCanvas;
  film?: Film;
  glass: OffscreenCanvas;
  x: number;
  y: number;
  across: number;
  down: number;
}

// The diagonal reflection breaks into two strokes on the upper-left bevel.
// Only the outer part of the clear pane takes the colour of the coating.
const glints = { Crimson: 0x5682afff, Jovian: 0x5affda7b, Saturnian: 0x54bdff81, Dorset: 0x54ffe0dc };
function reflection(s: Sight, u: number, v: number, glass: number) {
  if (glass >>> 24 > 125 || u * u + v * v < 0.56) return glass;
  const cut = u + v;
  const span = Math.abs(u - v);
  if (span < 0.68 && cut < -1.12 && cut >= -1.23) return span < 0.26 && cut < -1.17 ? 0x70ddf4ff : glints[s.maker];
  if ((span < 0.46 && cut < -1.04 && cut >= -1.09) || (span < 0.58 && cut > 1.22 && cut < 1.32))
    return (glints[s.maker] & 0xffffff) | 0x30000000;
  return glass;
}

// Extents of the printed centre in kit/*-sights.js and guns/longwatch/aim.js.
// Coordinates are texel centres measured from the optical axis. Leave the ladder,
// stadia and Oracle's visible muzzle exactly where the kit put them.
function centre(s: Sight, x: number, y: number) {
  if (s.kind === 'scope' && s.weapon === 'Longwatch') return x < 5 && y > 0 && y < 6;
  if (s.kind !== 'optic') return x < 1 && Math.abs(y) < 1;
  switch (s.maker) {
    case 'Crimson':
      return x < 5 && Math.abs(y) < 4;
    case 'Jovian':
      return x + Math.abs(y) <= 2;
    case 'Saturnian':
      return x < 5 && y > -1 && y < 7;
    case 'Dorset':
      return x < 4 && y > 0 && y < 5;
  }
}

/** Separate metal from transmitting glass and its markings once, when equipping a gun. */
export function splitOptic(
  s: Sight,
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  finish?: WeaponSkin,
) {
  const src = new Uint32Array(pixels.buffer, pixels.byteOffset, w * h);
  const lens = new Uint32Array(src.length);
  const mask = new Uint8Array(src.length);
  // This sample lies in the plain part of all twelve windows, above the centre mark.
  const clear = src[(cy - 5) * w + cx + 3]!;
  let across = 0,
    down = 0;
  for (let i = 0; i < src.length; i++) {
    const u = (i % w) - cx + 0.5;
    const v = Math.floor(i / w) - cy + 0.5;
    const x = Math.abs(u),
      y = Math.abs(v);
    const colour = centre(s, x, v) ? clear : src[i]!;
    const alpha = colour >>> 24;
    if (!alpha) continue;
    if (alpha < 255) {
      // Preserve the authored reflection steps. Give the clear centre a light coat,
      // and the inner bevel more density without making a second copy of the pane.
      across = Math.max(across, x);
      down = Math.max(down, y);
      const opacity = Math.min(211, alpha + (s.kind === 'reflex' ? 14 : 20));
      lens[i] = (colour & 0xffffff) | (opacity << 24);
      mask[i] = 1;
      src[i] = 0;
    }
  }
  // The first and last glass pixel bound the fixed markings on each scanline.
  // Keep them out of scene lighting and pin the seal during corner refinement.
  for (let row = 0; row < src.length; row += w) {
    let l = row,
      r = row + w - 1;
    while (l < r && !mask[l]) l++;
    while (r > l && !mask[r]) r--;
    for (let j = l; j <= r; j++) {
      if (mask[j]) {
        const u = (j - row - cx + 0.5) / across;
        const v = (row / w - cy + 0.5) / down;
        lens[j] = reflection(s, u, v, lens[j]!);
        continue;
      }
      if (l === r || !src[j]) continue;
      lens[j] = src[j]!;
      mask[j] = 1;
      src[j] = 0;
    }
  }
  // Edge-to-edge crossbars can hide a whole row of the pane. Find them
  // between the transparent samples above and below as well, so neither
  // a skin nor room light can reach the outer ends of the stadia.
  for (let col = 0; col < w; col++) {
    let top = col,
      bottom = col + (h - 1) * w;
    while (top < bottom && !mask[top]) top += w;
    while (bottom > top && !mask[bottom]) bottom -= w;
    for (let j = top + w; j < bottom; j += w) {
      if (mask[j] || !src[j]) continue;
      lens[j] = src[j]!;
      mask[j] = 1;
      src[j] = 0;
    }
  }
  const frame = new Uint8ClampedArray(16 * w * h);
  refineReady(pixels, w, h, frame, mask);
  const metal = new Uint32Array(frame.buffer);
  const housing = inkHousing(metal, metal, 2 * w, false, finish);
  return { frame, mask: housing, glass: new Uint8ClampedArray(lens.buffer), across, down };
}

export function prepareOptic(
  sheet: ImageBitmap,
  gun: GunAtlas[string],
  v: Firearm,
  s: Sight,
  finish?: WeaponSkin,
): OpticPlate | undefined {
  const tile = v.optic?.aim;
  if (!tile || s.kind === 'iron' || s.kind === 'projection') return;
  const [u, t, w, h] = gun.at[tile[0]]!;
  const cx = 96 - tile[1],
    cy = (v.turns ? 62 : 54) - tile[2];
  if (cx < 5 || cy < 5 || cx + 5 > w || cy + 7 > h) return;
  const stage = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  stage.drawImage(sheet, u, t, w, h, 0, 0, w, h);
  const { frame, mask, glass, across, down } = splitOptic(
    s,
    stage.getImageData(0, 0, w, h).data,
    w,
    h,
    cx,
    cy,
    isMovingSkin(finish) ? undefined : finish,
  );
  const film = isMovingSkin(finish) && finishFilm(finish, new Uint32Array(frame.buffer), mask, 2 * w, tile[1], tile[2]);
  return {
    ...(film && { film }),
    frame: wrapMap(frame, 2 * w, 2 * h),
    glass: wrapMap(glass, w, h),
    x: -cx,
    y: -cy,
    across,
    down,
  };
}

let lit: Pen | undefined;
export function drawOptic(g: Pen, plate: OpticPlate, shade: number, lamp: string, cast: number, step = 0) {
  const { frame, glass, x, y } = plate;
  const { width: w, height: h } = frame;
  if (plate.film) coatSight(frame, plate.film, step);
  let image = frame;
  if (shade || cast) {
    if (!lit || lit.canvas.width !== w || lit.canvas.height !== h) lit = new OffscreenCanvas(w, h).getContext('2d')!;
    lit.globalCompositeOperation = 'copy';
    lit.drawImage(frame, 0, 0);
    lit.globalCompositeOperation = 'source-atop';
    if (shade) {
      lit.globalAlpha = shade;
      lit.fillStyle = SHADE;
      lit.fillRect(0, 0, w, h);
    }
    if (cast) {
      lit.globalAlpha = cast;
      lit.fillStyle = lamp;
      lit.fillRect(0, 0, w, h);
    }
    lit.globalAlpha = 1;
    image = lit.canvas;
  }
  g.imageSmoothingEnabled = false;
  g.drawImage(image, x, y, w / 2, h / 2);
  g.drawImage(glass, x, y);
}
