// A mission's ground from above, as both of its maps show it: the one the squad picks its landing on, and the wrist's.
// Heights are shaded from the north-west and lined every ten metres. Ground nobody can stand on is told by its pattern
// as well as its color: mountainsides are hatched, and water is ruled.
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { isHighway } from './highways.ts';
import { pitch, type Samples } from './missionGround.ts';

/** Pixels to a sample, each way. */
const fine = 2;

export interface GroundChart {
  /** The ground, and the same with what is built on it. */
  readonly ground: OffscreenCanvas;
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
  rim: Ink = [123, 235, 223],
  way: Ink = [120, 152, 142];
const built = '#62a0a6';

/** Metres from a mission's edge, inside it. */
export type Within = (x: number, z: number) => number;

/** The ground's own pixels, `side` of them each way, clear past the mission's edge. */
export function chartPixels(ground: Samples, within: Within): { side: number; pixels: Uint8ClampedArray<ArrayBuffer> } {
  const { side: count, heights, shut, region } = ground,
    side = (count - 1) * fine + 1,
    pixels = new Uint8ClampedArray(side * side * 4);
  let [least, most] = [Infinity, -Infinity];
  for (const [id, height] of heights.entries())
    if (!shut[id] && within(ground.place(id).x, ground.place(id).z) > 0)
      [least, most] = [Math.min(least, height), Math.max(most, height)];
  // Level ground is neither high nor low, however its few bumps lie.
  const span = Math.max(24, most - least),
    base = (least + most - span) / 2;
  const at = (i: number, j: number) => heights[Math.min(count - 1, j) * count + Math.min(count - 1, i)]!;
  const levels = new Float64Array(side * side);
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const [i, j] = [u >> 1, v >> 1],
        [s, t] = [(u & 1) / fine, (v & 1) / fine];
      const [north, south] = [at(i, j) * (1 - s) + at(i + 1, j) * s, at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s];
      levels[v * side + u] = north * (1 - t) + south * t;
    }
  const inside = (u: number, v: number) => within(ground.west + (u * pitch) / fine, ground.north + (v * pitch) / fine);
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const margin = inside(u, v);
      if (margin < 0) continue;
      const id = v * side + u,
        height = levels[id]!,
        [east, south] = [levels[u + 1 < side ? id + 1 : id]!, levels[v + 1 < side ? id + side : id]!],
        sample = Math.round(v / fine) * count + Math.round(u / fine),
        // How far the ground here turns from the light in the north-west.
        shade = Math.max(-0.55, Math.min(0.55, (east - height + south - height) * -0.42)),
        up = Math.max(0, Math.min(1, (height - base) / span));
      let ink: Ink,
        light = 1 + shade;
      if (shut[sample] === 2) {
        ink = water;
        light = v % 6 ? 1 : 1.5;
      } else if (shut[sample]) {
        ink = rock;
        light = (1 + shade) * ((u + v) % 7 ? 1 : 2.1);
      } else ink = low.map((value, n) => value + (high[n]! - value) * up) as unknown as Ink;
      const line = (step: number) => {
        const own = Math.floor(height / step);
        return own !== Math.floor(east / step) || own !== Math.floor(south / step);
      };
      if (!shut[sample] && line(10)) light *= line(50) ? 1.75 : 1.32;
      if (margin < 2) [ink, light] = [rim, 0.7];
      for (let n = 0; n < 3; n++) pixels[id * 4 + n] = ink[n]! * light;
      pixels[id * 4 + 3] = 255;
    }
  // Paint the through road last. A bright contour must not show through the carriageway.
  const roads = region.roads.toSorted((a, b) => Number(isHighway(region, a)) - Number(isHighway(region, b)));
  for (const road of roads) {
    const { line, minor } = road,
      arterial = isHighway(region, road);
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
        const wide = minor ? 2 : arterial && !(a.bridge || b.bridge) ? 4 : 3;
        for (let j = -wide; j <= wide; j++)
          for (let i = -wide; i <= wide; i++) {
            const [p, q] = [u + i, v + j];
            if (Math.min(p, q) < 0 || Math.max(p, q) >= side || i * i + j * j > wide * wide || inside(p, q) < 2)
              continue;
            const id = (q * side + p) * 4;
            for (let m = 0; m < 3; m++) pixels[id + m] = way[m]! + (arterial ? 38 : 0);
          }
      }
    }
  }
  return { side, pixels };
}

const made = new WeakMap<Samples, GroundChart>();
/** The pictures of a mission's ground, made once for both its maps. */
export function groundChart(ground: Samples, within: Within, parts: readonly FieldPart[]): GroundChart {
  const known = made.get(ground);
  if (known) return known;
  const { side, pixels } = chartPixels(ground, within),
    [bare, picture] = [new OffscreenCanvas(side, side), new OffscreenCanvas(side, side)],
    pen = picture.getContext('2d')!,
    scale = fine / pitch;
  bare.getContext('2d')!.putImageData(new ImageData(pixels, side, side), 0, 0);
  pen.drawImage(bare, 0, 0);
  pen.globalCompositeOperation = 'source-atop';
  pen.fillStyle = built;
  for (const part of parts) {
    const { x, z, w, d, yaw, id, kind } = part;
    // A map of 800 m has no use for a fence post or a boulder, nor for what a building will leave if it falls. A
    // bridge is the road it carries.
    if (
      kind === 'deck' ||
      part.ceiling ||
      part.h <= 0.15 ||
      part.y - part.h / 2 > ground.region.height(x, z) + 2 ||
      !standsWhole(part) ||
      id.startsWith('rock') ||
      Math.max(w, d) < 2
    )
      continue;
    const [cos, sin] = [Math.cos(yaw) * scale, Math.sin(yaw) * scale];
    pen.setTransform(cos, -sin, sin, cos, (x - ground.west) * scale, (z - ground.north) * scale);
    pen.fillRect(-Math.max(1, w) / 2, -Math.max(1, d) / 2, Math.max(1, w), Math.max(1, d));
  }
  const chart = { ground: bare, picture, west: ground.west, north: ground.north, metres: (ground.side - 1) * pitch };
  made.set(ground, chart);
  return chart;
}
