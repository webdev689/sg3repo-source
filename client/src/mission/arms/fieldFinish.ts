import { filmAtEye } from '../operations/weather.ts';
import type { Camera, Point } from '../render/g.ts';

/** Only the gun receives this material. It lives on the 192x108 weapon plate, below hands and reticles. */
export interface FieldFinish {
  wet: number;
  shade: number;
  grit: number;
  frost: number;
  iron: number;
  drift: number;
  flash: number;
  slight: boolean;
}

export function fieldFinish(cam: Camera | undefined, t: number, steady: boolean): FieldFinish | undefined {
  const air = cam?.atmosphere,
    weather = air?.weather;
  if (!cam) return;
  const roof = cam.sheltered || cam.gallery;
  const shade = Math.max(roof ? 0.38 : 0, (1 - (cam.solar?.day ?? 1)) * 0.46);
  const front = roof ? 0 : (air?.front ?? 0);
  const { climate = 0, patina = 0 } = weather ?? {};
  const wet = roof || !air ? 0 : filmAtEye(air, cam);
  const frost = climate === 2 ? front : 0;
  const grit = climate === 1 ? wet * 0.63 : climate === 2 ? 0 : front;
  const flash = steady ? 0 : (weather?.lightning ?? 0) * front;
  if (Math.max(wet, frost, grit, flash, shade) < 0.045) return;
  return {
    wet,
    shade,
    grit,
    frost,
    iron: ((patina >>> 6) & 63) / 63,
    drift: steady ? 0 : Math.floor(t * 6),
    flash,
    slight: cam.visualTier === 0,
  };
}

/** What a gun out of the sun is darkened with, and how much of it one takes that a lamp or a flash also lights. */
export const SHADE = '#101b2a';
export function shadeOn(coat: FieldFinish | undefined, light: Point | undefined, moving: boolean): number {
  if (!coat?.shade) return 0;
  const cast = light ? Math.max(...light) : 0;
  return coat.shade * (moving ? 0.32 : 1) * (1 - Math.min(0.8, cast * 0.76 + coat.flash));
}

type Pen = OffscreenCanvasRenderingContext2D;
// Each fleck is anchored to the current tile. Only rain beads slide, in whole texels.
export function fouling(g: Pen, coat: FieldFinish, x: number, y: number, w: number, h: number) {
  const { wet, grit, iron, frost, flash, drift, slight } = coat;
  g.globalCompositeOperation = 'source-atop';
  if (flash > 0.02) {
    g.fillStyle = '#c7e5ff';
    g.globalAlpha = Math.min(0.22, flash * 0.23);
    g.fillRect(x, y, w, h);
  }
  if (grit > 0.08 || frost > 0.08) {
    g.globalAlpha = 0.52 * Math.max(grit, frost);
    g.fillStyle = frost > 0.08 ? '#cae4e7' : iron > 0.55 ? '#985d38' : wet > 0.1 ? '#68533a' : '#ad916c';
    const count = slight ? 7 : 15;
    for (let i = 0; i < count; i++) {
      const u = (i * 37 + 17) % 101,
        v = (i * 23 + 4) % 45;
      g.fillRect(
        x + Math.floor(w * u * 0.0096),
        y + Math.floor(h * (frost > 0.08 ? v : 51 + v) * 0.01),
        1 + (i % 3),
        1 + (i % 2),
      );
    }
  }
  if (wet > 0.08) {
    g.fillStyle = '#b6dbe1';
    g.globalAlpha = 0.53 * wet;
    for (let i = 0; i < (slight ? 4 : 10); i++) {
      const top = (i * 13 + 1 + Math.floor(drift / (3 + (i % 3)))) % Math.max(1, h - 2);
      g.fillRect(x + ((i * 19 + 6) % w), y + top, 1, 1 + (i % 3));
    }
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

/** A thin veil and paired glints along the glass. Keep the central nine texels clear;
 * the red dot or crosshairs are drawn above this by the original sight. */
export function lensWater(g: Pen, coat: FieldFinish, cx: number, cy: number, rx: number, ry: number) {
  const mist = Math.max(coat.frost, coat.wet);
  if (mist < 0.09 || rx < 5 || ry < 5) return;
  const x = Math.floor(cx),
    y = Math.floor(cy),
    a = Math.floor(rx),
    b = Math.floor(ry);
  g.fillStyle = '#cadee6';
  g.globalAlpha = 0.13 * mist;
  for (const sign of [-1, 1]) {
    g.fillRect(x + sign * (a - 1), y - Math.floor(b * 0.52), 1, Math.floor(b * 1.04));
    g.fillRect(x - Math.floor(a * 0.54), y + sign * (b - 1), Math.floor(a * 1.08), 1);
  }
  if (coat.wet > 0.13) {
    for (let i = 0; i < (coat.slight ? 2 : 5); i++) {
      const side = (i % 2 ? 1 : -1) * Math.max(5, Math.floor(a * (0.54 + (i % 3) * 0.09)));
      const row = ((17 * i + Math.floor(coat.drift / (4 + i))) % b) - Math.floor(b / 2);
      g.globalAlpha = 0.26 * coat.wet;
      g.fillStyle = '#152736';
      g.fillRect(x + side, y + row, 1, 2);
      g.globalAlpha = 0.55 * coat.wet;
      g.fillStyle = '#e2f8fd';
      g.fillRect(x + side, y + row, 1, 1);
    }
  }
  g.globalAlpha = 1;
}
