import type { Firearm } from './firearmAtlas.ts';

// R8's lens material stores each reflection step in its own alpha band
// (CLEAR in tools/guns/page/src/finish.js). The five Saturnian prisms were
// baked as open panes. Recover their four steel/jade steps using the same
// bands as kit/saturnian-sights.js, preserving the reflections as the gun rolls.
const prism: Readonly<Record<number, number>> = { 22: 0x15191e, 44: 0x272e34, 90: 0x008650, 175: 0x89ffc4 };

export function hasPrismBand(pixels: Uint32Array) {
  return pixels.some((c) => prism[c >>> 24] !== undefined);
}

// R8 joined the transparent lens to the gun before splitting out the sight.
// Where solid receiver pixels won the depth test there is no glass sample to
// recolour. Recover only enclosed holes sharing a side with the prism, using
// the native rim before the half-pixel corner pass. An opening under the shoe
// reaches the outside of the tile and must stay open.
export function restorePrism(data: Uint8ClampedArray, w: number, h: number, guard: Uint8Array) {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || guard[i] !== 255 || data[4 * i + 3]) continue;
    let length = 1,
      closed = true,
      glass = false;
    queue[0] = i;
    seen[i] = 1;
    for (let j = 0; j < length; j++) {
      const p = queue[j]!;
      if (p < w || p >= w * (h - 1) || p % w === 0 || p % w === w - 1) {
        closed = false;
        continue;
      }
      for (const q of [p - w, p - 1, p + 1, p + w]) {
        const a = data[4 * q + 3]!;
        if (prism[a]) glass = true;
        if (a) continue;
        if (guard[q] !== 255 || q < w || q >= w * (h - 1) || q % w === 0 || q % w === w - 1) {
          closed = false;
          continue;
        }
        if (seen[q]) continue;
        seen[q] = 1;
        queue[length++] = q;
      }
    }
    if (closed && glass) {
      for (let j = 0; j < length; j++) data[4 * queue[j]! + 3] = 22;
    }
  }
}

// In R8 the Meridian is the only transmitting magnifier. Its brightest band
// gives the reflected sky's direction even on a rolled receiver. Work in that
// coordinate system so the coating turns with the lens, including on a pistol.
function meridian(data: Uint8ClampedArray, w: number) {
  let n = 0,
    cx = 0,
    cy = 0,
    highlights = 0,
    hx = 0,
    hy = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!;
    if (!prism[a]) continue;
    const x = (i / 4) % w,
      y = Math.floor(i / 4 / w);
    cx += x;
    cy += y;
    n++;
    if (a === 175) {
      hx += x;
      hy += y;
      highlights++;
    }
  }
  // At the end of a reload the ocular can disappear behind the hand.
  if (n < 64 || !highlights) return;
  cx /= n;
  cy /= n;
  const u = hx / highlights - cx,
    v = hy / highlights - cy;
  const span = u * u + v * v;
  if (span < 1) return;
  return (i: number, a: number) => {
    const x = (i % w) - cx,
      y = Math.floor(i / w) - cy;
    const along = (u * x + v * y) / span;
    // A narrow glint inside a much dimmer jade coating, a cool sky above
    // the axis, deep steel below, and a second, muted return on the far lip.
    const across = (v * x - u * y) / span;
    if (a === 175) {
      if (along > 1.055 && Math.abs(across) < 0.32) return 0xffefcb;
      return along > 1.015 ? 0x89fac5 : along > 0.94 ? 0x21d994 : 0x07a370;
    }
    if (a === 90) return 0x087b56;
    if (a === 44) return along > 0 ? 0x0e5044 : 0x104338;
    return along > 0.57
      ? 0x135849
      : along > 0.16
        ? 0x0c3b36
        : along > -0.18
          ? 0x082529
          : along > -0.86
            ? 0x081a23
            : 0x0d342f;
  };
}

// A reflex is transmissive head-on. Seen from the side the dielectric
// coating dominates. Key the reflected band to the baked glint so it turns
// with the glass, even while the pistol is rolling.
function reflex(data: Uint8ClampedArray, w: number) {
  let n = 0,
    x = 0,
    y = 0,
    bright = 0,
    hx = 0,
    hy = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!;
    if (a === 255 || a === 0) continue;
    const u = (i / 4) % w,
      v = Math.floor(i / 4 / w);
    x += u;
    y += v;
    n++;
    if (a === 175) {
      hx += u;
      hy += v;
      bright++;
    }
  }
  if (n < 12 || !bright) return;
  x /= n;
  y /= n;
  hx = hx / bright - x;
  hy = hy / bright - y;
  const span = hx * hx + hy * hy;
  if (span < 1) return;
  return (i: number, alpha: number) => {
    const u = ((i / 4) % w) - x,
      v = Math.floor(i / 4 / w) - y;
    const d = (hx * u + hy * v) / span;
    const cross = (hy * u - hx * v) / span;
    if (alpha === 175 || alpha === 130) {
      data[i + 3] = alpha === 175 ? 238 : 206;
      return;
    }
    if (alpha !== 22 && alpha !== 44 && alpha !== 90) return;
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!;
    const shade = d < -0.46 ? 0.53 : d < 0.17 ? 0.73 : 0.93;
    const shine = d > -0.48 && d < -0.2 && cross < 0.27 && cross > -0.7;
    const factor = shine ? 1.45 : alpha === 44 ? 1.08 : shade;
    // A clear red reflex looks brown over pale skies unless its coating
    // rejects the cross-channel light on the dark side of the glass.
    const ruby = r > g * 1.5 && r > b * 1.2;
    data[i] = r * factor * (ruby ? 1.1 : 1);
    data[i + 1] = g * factor * (ruby ? 0.72 : 1);
    data[i + 2] = b * factor;
    data[i + 3] = ruby
      ? shine
        ? 224
        : d < 0.17
          ? 247
          : 238
      : shine
        ? 207
        : alpha === 90
          ? 216
          : d < -0.46
            ? 230
            : 220;
  };
}

/** Only off-axis sight tiles at equip time. The metal, clear space outside
 *  the housing and already sealed optics pass through byte for byte. */
export function offAxisGlass(data: Uint8ClampedArray, w: number, h: number, view: Pick<Firearm, 'zoom'>) {
  const tint = view.zoom < 1.5 ? reflex(data, w) : undefined;
  const coat = view.zoom === 2 ? meridian(data, w) : undefined;
  for (let i = 0; i < w * h * 4; i += 4) {
    const alpha = data[i + 3]!;
    if (!alpha || alpha === 255) continue;
    if (view.zoom < 1.5) {
      // With a mostly hidden lens only its source reflection survives.
      if (tint) tint(i, alpha);
      else if (alpha === 22 || alpha === 44) data[i + 3] = alpha + 42;
      continue;
    }
    if (prism[alpha] === undefined) continue;
    const colour = coat ? coat(i / 4, alpha) : prism[alpha]!;
    data[i] = colour >> 16;
    data[i + 1] = (colour >> 8) & 255;
    data[i + 2] = colour & 255;
    data[i + 3] = 255;
  }
}
