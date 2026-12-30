import { shopDesk, counterLane, shopPoint } from './marketPlan.ts';
import type { City, Rect } from './raumData.ts';
import { diff, plus, scaled, type V } from './raumPath.ts';

function cross(a: V, b: V): V {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit(a: V): V {
  return scaled(a, 1 / Math.hypot(...a));
}
function rgb(hex: string): V {
  const tint = parseInt(hex.slice(1), 16);
  return [((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255];
}
type Lettering = (text: string) => Rect;
const heading = (index: number) => (index < 2 ? -1 : 1);
const lane = (index: number) => (index % 2 ? 15.5 : -15.5);

export function districtPoint(index: number, x: number, y: number, z: number): V {
  const sign = heading(index);
  return [lane(index) - sign * x, y, sign * (z + 24)];
}

/** Local +Z points down the avenue. Keep the gallery, its collision and lighting in one coordinate system. */
export class DistrictMesh {
  private data = new Float32Array(65536);
  private cursor = 0;
  private city: City;
  private index: number;
  private lettering: Lettering;
  private direction: number;
  private centre: number;
  private counter: boolean;
  private start: number;
  private offset = 0;
  /** Reuse the local fixtures on a recessed wall or a projecting shopfront. */
  atDepth(depth: number, build: () => void) {
    const previous = this.offset;
    this.offset += depth;
    try {
      build();
    } finally {
      this.offset = previous;
    }
  }
  constructor(city: City, index: number | 'north', lettering: Lettering, counter = false) {
    this.counter = counter;
    this.city = city;
    this.index = index === 'north' ? 0 : index;
    this.start = index === 'north' ? 0 : 24;
    this.lettering = lettering;
    this.direction = heading(this.index);
    this.centre = index === 'north' ? 0 : lane(index);
  }
  finish() {
    return this.data.subarray(0, this.cursor);
  }
  world(x: number, y: number, z: number): V {
    if (this.counter) return shopPoint(this.index, x, y, z + this.offset);
    return [this.centre - this.direction * x, y, this.direction * (this.start + z)];
  }
  block(x: number, z: number, w: number, depth: number, yaw = 0) {
    const [a, , b] = this.world(x, 0, z);
    if (this.counter) yaw -= Math.PI / 2;
    this.city.blocks.push({ x: a, z: b, c: Math.cos(yaw), s: -Math.sin(yaw), w, d: depth });
  }
  lamp(x: number, y: number, z: number, radius: number, color: string, gain = 1) {
    this.city.lights.push([this.world(x, y, z), radius, rgb(color), gain, null]);
  }
  private vertex(pointAt: V, n: V, tint: V, across: number, down: number, mat: number) {
    if (this.cursor + 12 > this.data.length) {
      const next = new Float32Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    const a = this.data,
      i = this.cursor,
      sign = this.direction;
    if (this.counter) {
      a[i] = sign * (shopDesk + pointAt[2] + this.offset);
      a[i + 2] = counterLane(this.index) + sign * pointAt[0];
      a[i + 3] = sign * n[2];
      a[i + 5] = sign * n[0];
    } else {
      a[i] = this.centre - sign * pointAt[0];
      a[i + 2] = sign * (this.start + pointAt[2]);
      a[i + 3] = -sign * n[0];
      a[i + 5] = sign * n[2];
    }
    a[i + 1] = pointAt[1];
    a[i + 4] = n[1];
    a[i + 6] = tint[0];
    a[i + 7] = tint[1];
    a[i + 8] = tint[2];
    a[i + 9] = across;
    a[i + 10] = down;
    a[i + 11] = mat;
    this.cursor += 12;
  }
  private face(pointAt: V, x: V, y: V, n: V, tint: V, mat: number, region?: Rect) {
    const a = diff(plus(pointAt, y), x),
      b = plus(plus(pointAt, y), x),
      depth = diff(diff(pointAt, y), x),
      corner = plus(diff(pointAt, y), x);
    const [across, down, w, h] = region ?? [0, 0, Math.hypot(...x) * 0.76, Math.hypot(...y) * 0.76];
    this.vertex(a, n, tint, across, down, mat);
    this.vertex(depth, n, tint, across, down + h, mat);
    this.vertex(corner, n, tint, across + w, down + h, mat);
    this.vertex(a, n, tint, across, down, mat);
    this.vertex(corner, n, tint, across + w, down + h, mat);
    this.vertex(b, n, tint, across + w, down, mat);
  }
  // Triangular cloth gores and cut crystal facets need one flat normal per face.
  facet(a: V, b: V, tip: V, color: string, mat = 2) {
    const edge = diff(b, a),
      seam = diff(tip, a);
    const normal = unit(cross(edge, seam)),
      tint = rgb(color);
    this.vertex(a, normal, tint, 0, 0, mat);
    this.vertex(b, normal, tint, Math.hypot(...edge) * 0.38, 0, mat);
    this.vertex(tip, normal, tint, 0, Math.hypot(...seam) * 0.38, mat);
  }
  // Four corners let an awning taper or a curtain gather at a tie.
  // Keep the cloth in the same material, light and shadow passes as the frame.
  sheet(a: V, b: V, farCorner: V, hem: V, color: string, mat = 2) {
    const edge = diff(b, a),
      seam = diff(hem, a);
    const n = unit(cross(edge, seam)),
      tint = rgb(color);
    const w = Math.hypot(...edge) * 0.38,
      h = Math.hypot(...seam) * 0.38;
    this.vertex(a, n, tint, 0, 0, mat);
    this.vertex(b, n, tint, w, 0, mat);
    this.vertex(farCorner, n, tint, w, h, mat);
    this.vertex(a, n, tint, 0, 0, mat);
    this.vertex(farCorner, n, tint, w, h, mat);
    this.vertex(hem, n, tint, 0, h, mat);
  }
  private prism(pointAt: V, x: V, y: V, z: V, tint: V, mat: number) {
    const sides = [x, y, z];
    for (let i = 0; i < 3; i++) {
      const half = sides[i]!,
        across = sides[(i + 1) % 3]!,
        down = sides[(i + 2) % 3]!;
      const n = unit(half);
      this.face(plus(pointAt, half), across, down, n, tint, mat);
      this.face(diff(pointAt, half), across, down, scaled(n, -1), tint, mat);
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, depth: number, color: string, mat = 1, yaw = 0) {
    const tint = Math.cos(yaw),
      sign = Math.sin(yaw);
    this.prism(
      [x, y, z],
      [(w * tint) / 2, 0, (-w * sign) / 2],
      [0, h / 2, 0],
      [(depth * sign) / 2, 0, (depth * tint) / 2],
      rgb(color),
      mat,
    );
  }
  beam(a: V, b: V, width: number, color: string, mat = 6) {
    const z = scaled(diff(b, a), 0.5);
    if (!Math.hypot(...z)) return;
    const x = unit(cross(Math.abs(unit(z)[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0], z)),
      y = unit(cross(z, x));
    this.prism(scaled(plus(a, b), 0.5), scaled(x, width / 2), scaled(y, width / 2), z, rgb(color), mat);
  }
  tube(a: V, b: V, radius: number, color: string, mat = 6, sides = 8) {
    const z = scaled(diff(b, a), 0.5),
      tint = rgb(color);
    if (!Math.hypot(...z)) return;
    const n = unit(z),
      x = unit(cross(Math.abs(n[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0], z)),
      y = unit(cross(z, x));
    const point = (i: number) =>
      plus(
        scaled(x, radius * Math.cos((i * 2 * Math.PI) / sides)),
        scaled(y, radius * Math.sin((i * 2 * Math.PI) / sides)),
      );
    for (let i = 0; i < sides; i++) {
      const left = point(i),
        right = point(i + 1),
        mid = scaled(plus(left, right), 0.5);
      this.face(plus(scaled(plus(a, b), 0.5), mid), scaled(diff(right, left), 0.5), z, unit(mid), tint, mat);
      for (const pointAt of [a, b]) {
        const normal = pointAt === a ? scaled(n, -1) : n;
        this.vertex(pointAt, normal, tint, 0.5, 0.5, mat);
        this.vertex(plus(pointAt, left), normal, tint, 0, 0, mat);
        this.vertex(plus(pointAt, right), normal, tint, 1, 0, mat);
      }
    }
  }
  /** Rehang a painted panel from the city's atlas without baking a second copy. */
  marketPanel(
    panel: 'awning' | 'back' | 'counter',
    y: number,
    z: number,
    w: number,
    h: number,
    reverse = false,
    side = 0,
  ) {
    const rect = this.city.tex['market.' + panel + this.index];
    if (!rect) return;
    const axis = reverse ? -1 : 1;
    const [left, top, width, height] = rect;
    // Seen from outside, the reading direction of each side sign follows the wall.
    const centre: V = side ? [side, y, z] : [0, y, z];
    const tangent: V = side ? [0, 0, (Math.sign(side) * w) / 2] : [(axis * w) / 2, 0, 0];
    const normal: V = side ? [Math.sign(side), 0, 0] : [0, 0, -axis];
    this.face(centre, tangent, [0, h / 2, 0], normal, [1, 1, 1], panel === 'awning' ? 12 : 13, [
      (left + 0.5) / 2048,
      (top + 0.5) / 2048,
      (width - 1) / 2048,
      (height - 1) / 2048,
    ]);
  }
  /** A screen on the curved memorial. Reuse the city texture and its decal pass. */
  radialFace(center: V, yaw: number, w: number, h: number, key: string, color?: string) {
    const sine = Math.sin(yaw),
      cosine = Math.cos(yaw);
    const tangent: V = [(w * cosine) / 2, 0, (-w * sine) / 2];
    const normal: V = [-sine, 0, -cosine];
    const up: V = [0, h / 2, 0];
    if (color) return this.face(center, tangent, up, normal, rgb(color), 12, this.lettering(key));
    const rect = this.city.tex[key];
    if (!rect) return;
    const [x, y, width, height] = rect;
    this.face(center, tangent, up, normal, [1, 1, 1], 13, [
      (x + 0.5) / 2048,
      (y + 0.5) / 2048,
      (width - 1) / 2048,
      (height - 1) / 2048,
    ]);
  }
  glyph(x: number, y: number, z: number, size: number) {
    const [across, down, w, h] = this.city.tex['glyph' + this.index]!;
    this.face([x, y, z], [size / 2, 0, 0], [0, size / 2, 0], [0, 0, -1], [1, 1, 1], 12, [
      across / 2048,
      down / 2048,
      w / 2048,
      h / 2048,
    ]);
  }
  sign(x: number, y: number, z: number, w: number, h: number, text: string, color: string, reverse = false) {
    const axis = reverse ? -1 : 1;
    this.face([x, y, z], [(axis * w) / 2, 0, 0], [0, h / 2, 0], [0, 0, -axis], rgb(color), 12, this.lettering(text));
  }
}
