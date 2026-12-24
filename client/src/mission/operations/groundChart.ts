// An open mission's ground from above, as both of its maps show it: the one the squad picks its landing on, and the
// wrist's. Heights are shaded from the north-west and lined every ten metres. Ground nobody can stand on is told by
// its pattern as well as its color: mountainsides are hatched, and water is ruled.
import type { XZ } from './land.ts';
import { pitch } from './missionGround.ts';
import type { OpenGround } from './sortiePlan.ts';

/** Pixels to a sample, each way. */
const fine = 2;

export interface GroundChart {
  readonly picture: OffscreenCanvas;
  /** The corner of the ground the picture starts at, and the metres it is across. */
  readonly west: number;
  readonly north: number;
  readonly metres: number;
}

type Ink = readonly [number, number, number];
const low: Ink = [13, 44, 58],
  high: Ink = [64, 108, 112],
  rock: Ink = [10, 24, 35],
  water: Ink = [12, 34, 66],
  built: Ink = [98, 160, 166],
  way: Ink = [120, 152, 142];

/** The picture's own pixels, `side` of them each way. */
export function chartPixels(ground: OpenGround): { side: number; pixels: Uint8ClampedArray<ArrayBuffer> } {
  const { side: count, heights, shut, room, region } = ground,
    side = (count - 1) * fine + 1,
    pixels = new Uint8ClampedArray(side * side * 4);
  let [least, most] = [Infinity, -Infinity];
  for (const [id, height] of heights.entries())
    if (!shut[id]) [least, most] = [Math.min(least, height), Math.max(most, height)];
  const at = (i: number, j: number) => heights[Math.min(count - 1, j) * count + Math.min(count - 1, i)]!;
  const levels = new Float64Array(side * side);
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const [i, j] = [u >> 1, v >> 1],
        [s, t] = [(u & 1) / fine, (v & 1) / fine];
      const [north, south] = [at(i, j) * (1 - s) + at(i + 1, j) * s, at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s];
      levels[v * side + u] = north * (1 - t) + south * t;
    }
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const id = v * side + u,
        height = levels[id]!,
        [east, south] = [levels[u + 1 < side ? id + 1 : id]!, levels[v + 1 < side ? id + side : id]!],
        sample = Math.round(v / fine) * count + Math.round(u / fine),
        // How far the ground here turns from the light in the north-west.
        shade = Math.max(-0.55, Math.min(0.55, (east - height + south - height) * -0.42)),
        up = Math.max(0, Math.min(1, (height - least) / (most - least || 1)));
      let ink: Ink,
        light = 1 + shade;
      if (shut[sample] === 2) {
        ink = water;
        light = v % 6 ? 1 : 1.5;
      } else if (shut[sample]) {
        ink = rock;
        light = (1 + shade) * ((u + v) % 7 ? 1 : 2.1);
      } else if (!room[sample]) ink = built;
      else ink = low.map((value, n) => value + (high[n]! - value) * up) as unknown as Ink;
      const line = (step: number) => {
        const own = Math.floor(height / step);
        return own !== Math.floor(east / step) || own !== Math.floor(south / step);
      };
      if (!shut[sample] && room[sample] && line(10)) light *= line(50) ? 1.75 : 1.32;
      for (let n = 0; n < 3; n++) pixels[id * 4 + n] = ink[n]! * light;
      pixels[id * 4 + 3] = 255;
    }
  // Roads over the ground, as wide as they are, but never across a building.
  for (const { line, minor } of region.roads)
    for (let n = 1; n < line.length; n++) {
      const [a, b] = [line[n - 1]!, line[n]!],
        steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      for (let k = 0; k < steps; k++) {
        const x = a.x + ((b.x - a.x) * k) / steps,
          z = a.z + ((b.z - a.z) * k) / steps;
        const [u, v] = [
          Math.round(((x - ground.west) * fine) / pitch),
          Math.round(((z - ground.north) * fine) / pitch),
        ];
        const wide = minor ? 2 : 3;
        for (let j = -wide; j <= wide; j++)
          for (let i = -wide; i <= wide; i++) {
            const [p, q] = [u + i, v + j];
            if (Math.min(p, q) < 0 || Math.max(p, q) >= side || i * i + j * j > wide * wide) continue;
            const id = (q * side + p) * 4;
            for (let m = 0; m < 3; m++) pixels[id + m] = way[m]!;
          }
      }
    }
  return { side, pixels };
}

const made = new WeakMap<OpenGround, GroundChart>();
/** The picture of a mission's ground, made once for both its maps. */
export function groundChart(ground: OpenGround): GroundChart {
  const known = made.get(ground);
  if (known) return known;
  const { side, pixels } = chartPixels(ground),
    picture = new OffscreenCanvas(side, side);
  picture.getContext('2d')!.putImageData(new ImageData(pixels, side, side), 0, 0);
  const chart = { picture, west: ground.west, north: ground.north, metres: (ground.side - 1) * pitch };
  made.set(ground, chart);
  return chart;
}

type Pen = Pick<
  OffscreenCanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'arc'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'fill'
  | 'stroke'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'createRadialGradient'
>;
interface Held extends XZ {
  readonly size: 'post' | 'light' | 'medium' | 'heavy';
}
const night = '#160b14',
  lit = '#ff5a4a',
  dim = '#e2968c';
/** How far a camp's glow reaches, pixels at a scale of one, by its size. */
const glows = { post: 9, light: 17, medium: 24, heavy: 32 } as const;

/** One of the enemy's places on a map. A camp glows, and has a spike for each of its nests: one, two or three. A
 *  post is a small ring round a dot. One that has fallen is crossed out. */
export function campMark(pen: Pen, x: number, y: number, { size }: Pick<Held, 'size'>, scale: number, fallen = false) {
  const reach = glows[size] * scale;
  pen.save();
  if (!fallen) {
    const haze = pen.createRadialGradient(x, y, 0, x, y, reach);
    haze.addColorStop(0, size === 'post' ? '#ff5a4a55' : '#ff4a3cb0');
    haze.addColorStop(0.45, size === 'post' ? '#ff5a4a22' : '#ff4a3c55');
    haze.addColorStop(1, '#ff4a3c00');
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, reach, 0, Math.PI * 2);
    pen.fill();
  }
  pen.lineWidth = 1.4 * scale;
  pen.strokeStyle = fallen ? '#8b9ca3' : dim;
  if (fallen) {
    const r = 4 * scale;
    pen.beginPath();
    pen.moveTo(x - r, y - r);
    pen.lineTo(x + r, y + r);
    pen.moveTo(x + r, y - r);
    pen.lineTo(x - r, y + r);
    pen.stroke();
  } else if (size === 'post') {
    pen.beginPath();
    pen.arc(x, y, 4 * scale, 0, Math.PI * 2);
    pen.stroke();
    pen.beginPath();
    pen.arc(x, y, 1.3 * scale, 0, Math.PI * 2);
    pen.fillStyle = dim;
    pen.fill();
  } else {
    const count = size === 'light' ? 1 : size === 'medium' ? 2 : 3,
      [w, h] = [4.2 * scale, 11 * scale];
    for (let n = 0; n < count; n++) {
      const left = x + (n - (count - 1) / 2) * w * 1.7,
        tall = h * (n === (count - 1) / 2 ? 1 : 0.76);
      pen.beginPath();
      pen.moveTo(left, y + h * 0.42 - tall);
      pen.lineTo(left + w, y + h * 0.42);
      pen.lineTo(left - w, y + h * 0.42);
      pen.closePath();
      pen.strokeStyle = night;
      pen.lineWidth = 2.4 * scale;
      pen.stroke();
      pen.fillStyle = lit;
      pen.fill();
    }
  }
  pen.restore();
}
