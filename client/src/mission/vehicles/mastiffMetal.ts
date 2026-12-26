// A part is built once in its own bearing, then instanced by modelFleet. The deck bakes the same
// triangles onto the shared vehicle sheet, whose camouflage takes the vessel's livery.
import { cos, min, rgba, sin, tau } from '../field/kit.ts';
import { move, turn, type Axes } from '../field/pantherRig.ts';
import { add, along, cross, dot, norm, rng, sub } from '../ordnance/kit.ts';
import type { Model, Picture, Point } from '../render/g.ts';
import { rgb } from '../render/geometry.ts';

export const iron = 0x39424a,
  dark = 0x20282e,
  black = 0x10171c,
  alloy = 0x778189,
  chrome = 0xb8bdb6;
export const paint = 0x717c74,
  edge = 0x9baba2,
  chalk = 0xebe6d0,
  signal = 0xed6926,
  amber = 0xffb347;
export const lens = 0x76f8ff,
  hot = 0xff4d25;

const light = norm([-0.48, 0.81, -0.35]);
let grain: Picture | undefined;

/** Fine scuffs stay on a plate as it turns. This sheet is independent of the vehicle packs. */
export function mastiffSkin(): Picture {
  if (grain) return grain;
  const canvas = rgba(256);
  const pen = canvas.getContext('2d')!;
  const pixels = pen.createImageData(256, 256);
  const rand = rng(713);
  for (let i = 0; i < 65536; i++) {
    const x = i % 256,
      y = i >> 8;
    const fleck = sin(x * 0.087 + sin(y * 0.05) * 2) + cos(y * 0.065 + sin(x * 0.172));
    const l = 231 + rand() * 30 + Math.round(fleck * 2) * 4 - (rand() < 0.016 ? 58 : 0);
    pixels.data.set([l, l, l, 255], i * 4);
  }
  pen.putImageData(pixels, 0, 0);
  for (let j = 0; j < 190; j++) {
    pen.fillStyle = j % 3 ? '#10161947' : '#ffffffd8';
    pen.fillRect(rand() * 256, rand() * 256, 1 + rand() ** 3 * 22, 1 + rand());
  }
  grain = canvas;
  return canvas;
}

/** Chamfered plates, turned pins and piping. Positions are in metres in each component's rest frame. */
export function metal(texture: Picture, fine: boolean) {
  const out: number[] = [];
  const deck = texture !== grain;
  function face(color: number, ring: Point[], normal: Point, polish = 1) {
    const shiny = color === lens || color === hot || color === amber;
    const painted = deck && (color === paint || color === edge);
    const exposure = shiny ? 1.32 : (0.78 + 0.31 * normal[1] + 0.38 * Math.max(-0.32, dot(normal, light))) * polish;
    const [r, g, b] = painted ? [1.24, 1.29, 1.26] : rgb(color);
    const at = (point: Point) => {
      const [x, y, z] = point;
      const u = Math.abs(normal[0]) > 0.65 ? z : x;
      const v = Math.abs(normal[1]) > 0.65 ? z : y;
      const [s, t] = !deck ? [0.48 + 0.24 * u, 0.5 + 0.22 * v] : painted ? [0.45 + 0.18 * u, 0.75 + 0.093 * v] : [0, 0];
      out.push(x, y, z, r * exposure, g * exposure, b * exposure, s, t);
    };
    for (let i = 2; i < ring.length; i++) {
      at(ring[0]!);
      at(ring[i - 1]!);
      at(ring[i]!);
    }
  }
  // The polygon winds from the lower left, counterclockwise as seen from the back.
  function shell(color: number, front: Point[], rear: Point[], axis: Point, rim = 1, caps = true) {
    if (caps) {
      face(color, front, [-axis[0], -axis[1], -axis[2]]);
      face(color, rear, axis);
    }
    for (let i = 0; i < front.length; i++) {
      const j = (i + 1) % front.length;
      const a = front[i]!,
        b = front[j]!,
        c = rear[j]!,
        d = rear[i]!;
      const n = norm(cross(sub(b, a), sub(d, a)));
      face(color, [a, b, c, d], n, rim);
    }
  }
  function panel(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    cut = 0,
    axes: Axes = turn(0),
  ) {
    const c = min(h * 0.46, w * 0.46, cut),
      a = w / 2,
      b = h / 2;
    const points =
      c > 0
        ? [
            [-a + c, -b],
            [a - c, -b],
            [a, -b + c],
            [a, b - c],
            [a - c, b],
            [-a + c, b],
            [-a, b - c],
            [-a, -b + c],
          ]
        : [
            [-a, -b],
            [a, -b],
            [a, b],
            [-a, b],
          ];
    const ring = (depth: number, inset = 0) =>
      points.map(([u, v]) => move(axes, [u! * (1 - inset / a), v! * (1 - inset / b), depth], [x, y, z]));
    const bevel = fine ? min(c * 0.38, d * 0.27, 0.034) : 0;
    const front = ring(-d / 2 + bevel),
      rear = ring(d / 2 - bevel);
    shell(color, front, rear, axes[2], 0.95, !bevel);
    if (bevel) {
      const f = ring(-d / 2, bevel),
        r = ring(d / 2, bevel);
      shell(color, f, front, axes[2], 1.18, false);
      shell(color, rear, r, axes[2], 1.13, false);
      face(color, f, sub([0, 0, 0], axes[2]));
      face(color, r, axes[2]);
    }
  }
  function tube(color: number, a: Point, b: Point, r: number, sides = 8, end = r) {
    const axis = norm(sub(b, a));
    const x = norm(cross(Math.abs(axis[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0], axis));
    const y = cross(axis, x);
    const n = fine ? sides : Math.min(6, sides);
    const ring = (p: Point, radius: number) =>
      Array.from({ length: n }, (_, i) => {
        const theta = (tau * (i + 0.5)) / n;
        return along(along(p, x, radius * cos(theta)), y, radius * sin(theta));
      });
    shell(color, ring(a, r), ring(b, end), axis);
  }
  function pipe(color: number, r: number, ...nodes: Point[]) {
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1]!,
        b = nodes[i]!;
      const dir = norm(sub(b, a));
      tube(color, along(a, dir, -0.35 * r), along(b, dir, 0.35 * r), r, 6);
    }
  }
  function hub(x: number, y: number, z: number, half: number, r: number) {
    const at = (dx: number): Point => add([x, y, z], [dx, 0, 0]);
    tube(dark, at(-half), at(half), r, 12);
    for (const s of [-1, 1]) {
      tube(alloy, at(half * s), at((half + 0.033) * s), r * 0.77, 10);
      tube(black, at((half + 0.033) * s), at((half + 0.046) * s), r * 0.51);
      if (fine) tube(chrome, at((half + 0.046) * s), at((half + 0.066) * s), r * 0.27, 6);
    }
  }
  return { fine, panel, tube, pipe, hub, finish: (): Model => ({ texture, vertices: new Float32Array(out) }) };
}
export type Metal = ReturnType<typeof metal>;
