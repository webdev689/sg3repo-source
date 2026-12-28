// Shared brushes for the survey's 960 by 320 terrain canvases. No frame readback.
import { bearing } from './shiftBearing.ts';
import type { Province } from './provinces.ts';
import type { ExpeditionPlan, Side } from './expeditionPlan.ts';
import { tone } from './ecology.ts';
import { noise, random } from './land.ts';

const width = 960,
  height = 320;
export function brush(ctx: OffscreenCanvasRenderingContext2D, seed: number) {
  const r = random(seed),
    n = noise(seed + 149);
  function rect(x: number, y: number, w: number, h: number, col: string | CanvasGradient) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function line(x: number, y: number, endX: number, endY: number, weight: number, col: string) {
    const steps = Math.ceil(Math.max(Math.abs(x - endX), Math.abs(y - endY), 1));
    ctx.fillStyle = col;
    for (let i = 0; i <= steps; i++) {
      ctx.fillRect(Math.round(x + ((endX - x) * i) / steps), Math.round(y + ((endY - y) * i) / steps), weight, weight);
    }
  }
  function sky(top: string, mid: string, bottom: string) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, top);
    sky.addColorStop(0.53, mid);
    sky.addColorStop(1, bottom);
    rect(0, 0, width, height, sky);
  }
  function glow(x: number, y: number, radius: number, col: string) {
    const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
    haze.addColorStop(0, col);
    haze.addColorStop(1, col.slice(0, 7) + '00');
    rect(x - radius, y - radius, 2 * radius, 2 * radius, haze);
  }
  function disk(x: number, y: number, radius: number, col: string) {
    ctx.fillStyle = col;
    for (let i = -radius; i <= radius; i++) {
      const w = Math.round(Math.sqrt(radius ** 2 - i ** 2));
      ctx.fillRect(x - w, y + i, 2 * w + 1, 1);
    }
  }
  return { ctx, r, n, rect, line, sky, glow, disk };
}
export type Brush = ReturnType<typeof brush>;

// A plumb mast has a feed line to the platform below. Its stays catch the low light.
export function mast(b: Brush, x: number, y: number, h: number, col: string, rim: string) {
  const { line, rect, glow } = b;
  line(x, y - h, x - h * 0.33, y, 1, col);
  line(x, y - h, x + h * 0.33, y, 1, col);
  rect(x - 2, y - h, 4, h, col);
  rect(x + 1, y - h, 1, h, rim);
  rect(x - 9, y - h * 0.78, 20, 3, col);
  rect(x - 5, y - h * 0.9, 10, 1, col);
  rect(x - 1, y - h - 1, 3, 3, '#ffccb2');
  glow(x, y - h, 8, '#ff5c3388');
}

// Preserve the original survey palette in daylight. Fade the terrain toward cool
// skylight after sunset while the electric lights and hot rock keep their own colour.
const surveys = new WeakMap<ExpeditionPlan, { sky: ReturnType<typeof bearing>; land: Province; night: number }>();
export function sunlight(plan: ExpeditionPlan) {
  const saved = surveys.get(plan);
  if (saved) return saved;
  const p = plan.province;
  const sky = bearing(p, plan.at);
  const night = Math.max(0, Math.min(1, (0.16 - sky.sun[1]) / 0.39));
  const twilight = 4 * night * (1 - night);
  function dim(colour: number) {
    return tone(colour, 0x172946, 0.46 * night, 1 - 0.61 * night);
  }
  const [a, b, c, d, e] = p.land;
  const land: Province =
    night === 0
      ? p
      : {
          ...p,
          land: [dim(a), dim(b), dim(c), dim(d), dim(e)],
          water: dim(p.water),
          sky: tone(p.sky, 0x040b21, night),
          haze: tone(tone(p.haze, 0xfc904b, twilight * 0.53), 0x273a5d, night),
        };
  const survey = { sky, land, night };
  surveys.set(plan, survey);
  return survey;
}

export function projection(side: Side, [east, up, south]: readonly [number, number, number]) {
  const [right, forward] =
    side === 'N' ? [east, -south] : side === 'E' ? [south, east] : side === 'S' ? [-east, south] : [-south, -east];
  if (forward <= 0 || Math.abs(right) > forward) return null;
  const scale = 352 / forward;
  return { x: Math.round(width / 2 + scale * right), y: Math.round(200 - scale * up), scale };
}

export function sunPosition(plan: ExpeditionPlan, side: Side) {
  const { sun } = sunlight(plan).sky;
  if (sun[1] < -0.047) return null;
  return projection(side, sun);
}

// A body may be below the horizon, behind the observer, or too high to see through
// the lintel. Use its chart bearing and angular size, then let terrain cover it.
export function bodies(b: Brush, plan: ExpeditionPlan, side: Side) {
  const { sky, land } = sunlight(plan);
  const tint = (value: number) => '#' + value.toString(16).padStart(6, '0');
  for (const body of [...sky.planets, ...sky.moons]) {
    if (!body.visible) continue;
    const disk = projection(side, body.direction);
    if (!disk) continue;
    const { x, y, scale } = disk;
    const radius = Math.max(1, Math.round(scale * Math.tan(body.radius)));
    if (y + radius < 0 || y - radius > height) continue;
    const shade = 'seed' in body ? noise(body.seed) : noise(body.id.length);
    const hue = land.haze;
    b.glow(x, y, radius * 1.68, tint(hue) + '37');
    for (let v = -radius; v <= radius; v++)
      for (let u = -radius; u <= radius; u++) {
        const d = 1 - (u * u + v * v) / (radius * radius);
        if (d < 0) continue;
        const light = Math.max(0, (-0.53 * u) / radius - (0.26 * v) / radius + 0.54 * Math.sqrt(d));
        const albedo = shade(u, v, 5) * 0.45 + shade(u, v, 11) * 0.55;
        const color = tone(land.sky, 0xfff5dd, Math.min(1, 0.28 + light * 0.78 + albedo * 0.15));
        b.rect(x + u, y + v, 1, 1, tint(tone(color, hue, 0.19)));
      }
  }
}

// Cargo line and outpost shared by the frozen landing sites.
export function iceStation(
  b: Brush,
  side: Side,
  district: number,
  focus: number,
  shade: string,
  cap: string,
  ice: string,
  foam: string,
) {
  const { rect, line } = b;
  if (side !== 'S') {
    for (let i = -2; i <= 2; i++) {
      const x = focus + 18 * i;
      rect(x - 9, 160, 18, 22, shade);
      rect(x - 9, 158, 18, 3, cap);
      rect(x - 7, 165, 11, 3, i === 1 ? ice : '#ffbe79');
    }
    if (side === 'E' || side === 'W') {
      const end = side === 'W' ? 0 : width;
      line(focus, 126, end, 86, 1, shade);
      for (const t of [0.15, 0.44, 0.84]) {
        const x = focus + t * (end - focus),
          y = 126 - t * 40;
        rect(x - 1, y, 2, 8, shade);
        rect(x - 8, y + 8, 16, 10, shade);
        rect(x - 6, y + 9, 11, 3, ice);
      }
    }
    if (side === 'N' && district % 3 === 2) {
      // Paired supply derricks on the cut. The far hook has stopped halfway.
      for (const s of [-1, 1]) {
        const u = focus + s * 31,
          top = s < 0 ? 112 : 126;
        line(u - 7, 160, u, top, 3, shade);
        line(u + 7, 160, u, top, 3, shade);
        line(u - s * 8, top + 5, u + s * 35, top + 5, 3, shade);
        line(u, top, u + s * 32, top + 5, 1, foam);
        line(u + s * 31, top + 6, u + s * 31, top + (s < 0 ? 20 : 11), 1, shade);
        rect(u + s * 31 - 2, top + (s < 0 ? 20 : 11), 5, 5, shade);
        rect(u - 1, top - 3, 3, 3, '#ff8844');
      }
    } else mast(b, focus, 160, side === 'N' ? 68 : 44, shade, cap);
  }
}
