import type { Atmosphere, Lens } from './conquestFlight.ts';
import { kit } from '../platform/kitSurface.ts';
import { BODIES, type ConquestPass, type Span } from '../gpu/conquestPass.ts';
import type { View } from '../platform/messages.ts';
import { chartHull } from './chartHulls.ts';
import type { Bounds, Campaign, Face, Paint, World, XY } from './conquestTypes.ts';

type Frame = readonly [number, number, number, number, number, number, number, number];
export type Atlas = Readonly<Record<string, Frame>>;
type Target = { id: string; bounds: Bounds; points?: readonly XY[] };

function contains(points: readonly XY[], x: number, y: number) {
  let inside = false;
  let last = points.at(-1);
  if (!last) return false;
  for (const point of points) {
    if (point[1] > y !== last[1] > y && x < ((last[0] - point[0]) * (y - point[1])) / (last[1] - point[1]) + point[0])
      inside = !inside;
    last = point;
  }
  return inside;
}

function packed(color: string) {
  const value = Number.parseInt(color.slice(1), 16);
  const rgb = color.length === 7 ? value : value >>> 8;
  const alpha = color.length === 7 ? 255 : value & 255;
  return (alpha << 24) | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16);
}

const fallback: Record<string, string> = {
  '’': "'",
  '–': '-',
  '—': '-',
  '−': '-',
  '←': '<',
  '→': '>',
  '·': '.',
  '…': '.',
  '×': 'x',
};
const white = 0xffffffff;
/** A globe's regions where no war is told: nobody's known, and none attacked. */
const NO_WAR: NonNullable<Parameters<Paint['planet']>[8]> = { held: 0, attacked: 0 };

// A typed stream shared by every chart view. Picking follows draw order, including the active scissor.
export class ChartPaint implements Paint {
  private values = new Float32Array(49152 * 6);
  private bits = new Uint32Array(this.values.buffer);
  private count = 0;
  private readonly objects = new Float32Array(BODIES * 8);
  private next = 1;
  private readonly frames: Atlas;
  private readonly worldIndex: Map<string, number>;
  private readonly spans: Span[] = [];
  private readonly targets: Target[] = [];
  private bounds: Bounds = { x: 0, y: 0, w: 1, h: 1 };
  private clipBox = this.bounds;
  private size: View = { width: 1, height: 1, ratio: 1 };
  constructor(frames: Atlas, data: Campaign) {
    this.frames = frames;
    this.worldIndex = new Map(data.worlds.map((world, index) => [world.id, index]));
  }
  private lens: Lens | undefined;

  /** Transforms are local to one field. Nested draws let a world follow its
   * exact angular size while the surrounding geometry passes out of view. */
  plane<T>(lens: Lens, draw: () => T): T {
    const parent = this.lens;
    this.lens = lens;
    try {
      return draw();
    } finally {
      this.lens = parent;
    }
  }
  private left = 0;
  private top = 0;
  begin(size: View, stage: Bounds, yaw: number, background = true, level?: number, air?: Atmosphere) {
    this.size = size;
    this.count = 0;
    this.next = 1;
    this.targets.length = 0;
    this.spans.length = 0;
    const w = size.width / size.ratio,
      h = size.height / size.ratio;
    const [top, right, bottom, left] = size.safe ?? [0, 0, 0, 0];
    this.left = left;
    this.top = top;
    this.bounds = { x: 0, y: 0, w: w - left - right, h: h - top - bottom };
    this.clip(null);
    this.objects.set([
      2 / w,
      -2 / h,
      1 / size.ratio,
      0,
      stage.w,
      stage.h,
      Math.sin((yaw * Math.PI) / 180) * 0.019,
      Math.cos((yaw * Math.PI) / 180) * 0.009,
    ]);
    if (!background) return;
    if (air) {
      // Red and green carry the two continuous camera weights to the
      // background shader in the existing packed vertex channel.
      const weights = (0xff000000 | Math.round(air.sector * 255) | (Math.round(air.orbit * 255) << 8)) >>> 0;
      this.quad(stage.x, stage.y, stage.w, stage.h, 13, weights);
    } else
      this.quad(
        stage.x,
        stage.y,
        stage.w,
        stage.h,
        level === undefined ? 7 : level === 0 ? 10 : level === 3 ? 12 : 11,
        white,
      );
  }
  submit(pass: ConquestPass, texture: GPUTexture, timestamps?: GPURenderPassTimestampWrites, overlay = false) {
    if (!this.count) return;
    pass.draw(texture, this.size, this.values, this.count, this.objects, this.spans, timestamps, overlay);
  }
  /** Finish layout before clipping so labels stay put as a report unfolds.
   * Only the visible part of the incoming panel can receive a press. */
  band<T>(top: number, bottom: number, live: boolean, ink: () => T): T {
    const hits = this.targets.length;
    this.clip(null);
    const start = this.spans.length - 1;
    const result = ink();
    let kept = hits;
    if (live) {
      for (let i = hits; i < this.targets.length; i++) {
        const target = this.targets[i]!;
        const box = target.bounds;
        const y = Math.max(top, box.y);
        const end = Math.min(bottom, box.y + box.h);
        if (end <= y) continue;
        // Polygons share their clip box. Keep it intact for other targets.
        target.bounds = { ...box, y, h: end - y };
        this.targets[kept++] = target;
      }
    }
    this.targets.length = kept;
    for (let i = start; i < this.spans.length; i++) {
      const span = this.spans[i]!;
      const end = Math.min(span.y + span.h, this.top + bottom);
      span.y = Math.max(span.y, this.top + top);
      span.h = Math.max(0, end - span.y);
    }
    this.clip(null);
    return result;
  }
  pick(x: number, y: number) {
    for (let index = this.targets.length - 1; index >= 0; index--) {
      const target = this.targets[index]!;
      if (!target.id) continue;
      const box = target.bounds;
      if (
        x >= box.x &&
        x < box.x + box.w &&
        y >= box.y &&
        y < box.y + box.h &&
        (!target.points || contains(target.points, x, y))
      )
        return target.id;
    }
    return '';
  }
  /** Share clipping and camera transforms with label hits. Empty IDs reserve space only. */
  reserve({ x, y, w, h }: Bounds) {
    this.hit('', x, y, w, h);
  }
  crowded({ x, y, w, h }: Bounds) {
    let hits = 0;
    for (const { id, bounds: mark, points } of this.targets) {
      if (
        points ||
        !(
          id === '' ||
          id.startsWith('cell-') ||
          id.startsWith('planet-') ||
          id.startsWith('system-') ||
          id.startsWith('sector-')
        )
      )
        continue;
      if (mark.x >= x + w || mark.x + mark.w <= x || mark.y >= y + h || mark.y + mark.h <= y) continue;
      const mid = mark.x + mark.w * 0.5;
      hits += mid > x && mid < x + w ? 5 : 1;
    }
    return hits;
  }
  clip(box: Bounds | null) {
    this.clipBox = box ?? this.bounds;
    if (this.spans.at(-1)?.start === this.count) this.spans.pop();
    // Clip and draw in the same safe-area space as the chart cursor.
    this.spans.push({
      ...this.clipBox,
      x: this.clipBox.x + this.left,
      y: this.clipBox.y + this.top,
      start: this.count,
    });
  }
  hit(id: string, x: number, y: number, w: number, h: number) {
    const lens = this.lens;
    if (lens) {
      if (!lens.active) return;
      x = lens.x + x * lens.scale;
      y = lens.y + y * lens.scale;
      w *= lens.scale;
      h *= lens.scale;
    }
    const box = this.clipBox;
    const left = Math.max(x, box.x),
      top = Math.max(y, box.y);
    const width = Math.min(x + w, box.x + box.w) - left,
      height = Math.min(y + h, box.y + box.h) - top;
    if (width > 0 && height > 0) this.targets.push({ id, bounds: { x: left, y: top, w: width, h: height } });
  }
  polygon(id: string, points: readonly XY[]) {
    const lens = this.lens;
    if (lens) {
      if (!lens.active) return;
      points = points.map(([x, y]): XY => [lens.x + x * lens.scale, lens.y + y * lens.scale]);
    }
    this.targets.push({ id, bounds: this.clipBox, points });
  }
  private point(x: number, y: number, texX: number, texY: number, color: number, mode: number) {
    const pos = this.count++ * 6;
    if (pos === this.values.length) {
      const copy = new Float32Array(this.values.length * 2);
      copy.set(this.values);
      this.values = copy;
      this.bits = new Uint32Array(copy.buffer);
    }
    const lens = this.lens;
    if (lens) {
      x = lens.x + x * lens.scale;
      y = lens.y + y * lens.scale;
      color = (color & 0x00ffffff) | (Math.round((color >>> 24) * lens.opacity) << 24);
    }
    this.values[pos] = x + this.left;
    this.values[pos + 1] = y + this.top;
    this.values[pos + 2] = texX;
    this.values[pos + 3] = texY;
    this.bits[pos + 4] = color;
    this.bits[pos + 5] = mode;
  }
  private quad(
    x: number,
    y: number,
    w: number,
    h: number,
    mode: number,
    top: number,
    bottom = top,
    texX = 0,
    texY = 0,
    endU = 1,
    endV = 1,
    angle = 0,
  ) {
    if (w <= 0 || h <= 0) return;
    let across = w,
      downward = 0,
      side = 0,
      down = h;
    if (angle) {
      across = Math.cos(angle) * w;
      downward = Math.sin(angle) * w;
      side = -Math.sin(angle) * h;
      down = Math.cos(angle) * h;
      x += (w - across - side) / 2;
      y += (h - downward - down) / 2;
    }
    this.point(x, y, texX, texY, top, mode);
    this.point(x + across, y + downward, endU, texY, top, mode);
    this.point(x + side, y + down, texX, endV, bottom, mode);
    this.point(x + side, y + down, texX, endV, bottom, mode);
    this.point(x + across, y + downward, endU, texY, top, mode);
    this.point(x + across + side, y + downward + down, endU, endV, bottom, mode);
  }
  /** The nearest whole screen pixel, for what has hard edges: between two, each edge moves in its own time and the
   *  shape crawls as the chart turns. */
  private whole(place: number, start: number) {
    return Math.round((place + start) * this.size.ratio) / this.size.ratio - start;
  }
  private filled(x: number, y: number, w: number, h: number, top: number, bottom = top) {
    const [left, over] = [this.whole(x, this.left), this.whole(y, this.top)];
    const least = 1 / this.size.ratio;
    this.quad(
      left,
      over,
      w > 0 ? Math.max(least, this.whole(x + w, this.left) - left) : 0,
      h > 0 ? Math.max(least, this.whole(y + h, this.top) - over) : 0,
      0,
      top,
      bottom,
    );
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    this.filled(x, y, w, h, packed(color));
  }
  gradient(x: number, y: number, w: number, h: number, top: string, bottom: string) {
    this.filled(x, y, w, h, packed(top), packed(bottom));
  }
  triangle(a: XY, b: XY, third: XY, color: string, colorB = color, colorC = color, material = 0) {
    this.point(a[0], a[1], 0, 0, packed(color), material);
    this.point(b[0], b[1], 0, 0, packed(colorB), material);
    this.point(third[0], third[1], 0, 0, packed(colorC), material);
  }
  line(x: number, y: number, endX: number, endY: number, color: string, width = 1) {
    const across = endX - x,
      downward = endY - y,
      length = Math.sqrt(across * across + downward * downward);
    if (!length || width <= 0) return;
    const half = (width * this.size.ratio + 1) / 2;
    const scale = half / (length * this.size.ratio);
    const side = -downward * scale,
      top = across * scale,
      tint = packed(color);
    this.point(x - side, y - top, half, -half, tint, 8);
    this.point(endX - side, endY - top, half, -half, tint, 8);
    this.point(x + side, y + top, half, half, tint, 8);
    this.point(x + side, y + top, half, half, tint, 8);
    this.point(endX - side, endY - top, half, -half, tint, 8);
    this.point(endX + side, endY + top, half, half, tint, 8);
  }
  private radialQuad(x: number, y: number, radius: number, mode: number, tint: number, extent = 1) {
    const delta = radius * extent;
    this.quad(x - delta, y - delta, 2 * delta, 2 * delta, mode, tint, tint, -extent, -extent, extent, extent);
  }
  circle(x: number, y: number, radius: number, color: string) {
    this.radialQuad(x, y, radius, 5, packed(color), 1 + 1 / (radius * this.size.ratio));
  }
  glow(x: number, y: number, radius: number, color: string) {
    this.radialQuad(x, y, radius, 6, packed(color));
  }
  private sphere(x: number, y: number, radius: number, range: number, params: number[]) {
    if (this.next >= BODIES) throw new RangeError('Too many visible chart bodies');
    this.objects.set(params, this.next * 8);
    // The art's own pixels, which are whole ones of its radius, keep their places on the screen's.
    const size = Math.max(1, this.lens ? radius : Math.round(radius));
    this.radialQuad(
      this.lens ? x : this.whole(x, this.left),
      this.lens ? y : this.whole(y, this.top),
      size,
      16 + this.next++,
      white,
      range,
    );
  }
  reveal() {
    return this.lens?.opacity ?? 1;
  }
  /** The tracked planet can outgrow its field during large zooms. Keep its
   * reticle, label spacing and touch area in that same local coordinate space. */
  disc(body: World, radius: number) {
    const lens = this.lens;
    return lens?.globe?.id === body.id ? lens.globe.radius / lens.scale : radius;
  }
  planet(
    body: World,
    x: number,
    y: number,
    radius: number,
    lon: number,
    lat: number,
    time: number,
    region = 0,
    ground = NO_WAR,
    hologram = false,
  ) {
    // Read before replacing the current field with its separately tracked disc.
    const resolve = this.reveal();
    const focus = this.lens?.globe;
    if (focus && focus.id === body.id) {
      if (focus.opacity < 0.002) return;
      this.plane({ scale: 1, x: 0, y: 0, active: false, opacity: focus.opacity }, () =>
        this.drawPlanet(
          body,
          focus.x,
          focus.y,
          focus.radius,
          focus.lon,
          focus.lat,
          time,
          region,
          ground,
          hologram,
          resolve,
        ),
      );
    } else this.drawPlanet(body, x, y, radius, lon, lat, time, region, ground, hologram, resolve);
  }

  private drawPlanet(
    body: World,
    x: number,
    y: number,
    radius: number,
    lon: number,
    lat: number,
    time: number,
    region: number,
    ground: typeof NO_WAR,
    hologram: boolean,
    resolve: number,
  ) {
    const index = this.worldIndex.get(body.id);
    if (index === undefined) return;
    // The atlas index occupies the integer part. Fractional bits carry the
    // Axis flag, cinematic mode and field reveal without a second uniform.
    const lens = hologram ? (ground.axis ? 0.5 : 0) + (ground.cinematic ? 0.25 : 0) + 0.125 * resolve : 0;
    this.sphere(x, y, radius, body.ring ? 1.9 : 1.15, [
      index + lens,
      radius,
      lon,
      lat,
      time,
      Number(body.ring) + 2 * ground.attacked,
      hologram ? -1 - region - 8 * (ground.pressure ?? 0) : region,
      ground.held,
    ]);
  }
  sun(x: number, y: number, radius: number, palette: number, time: number) {
    this.sphere(x, y, radius, 1.45, [-palette - 1, radius, time, 0, 0, 0, 0, 0]);
  }
  image(key: string, x: number, y: number, w: number, h: number, tint = '#ffffff', radians = 0) {
    const ship = chartHull(key);
    if (ship) {
      if (w <= 0 || h <= 0) return;
      const color = packed(tint),
        cos = Math.cos(radians),
        sin = Math.sin(radians);
      for (const [across, down] of ship.triangles)
        this.point(x + cos * w * across - sin * h * down, y + sin * w * across + cos * h * down, 0, 0, color, 0);
      return;
    }
    const frame = this.frames[key];
    if (!frame) return;
    const [texX, texY, width, height] = frame;
    const color = packed(tint);
    if (key === 'panorama') {
      if (this.next >= BODIES) throw new RangeError('No space for the inventory strip');
      this.objects[3] = this.next;
      this.objects.set(frame.slice(0, 4), this.next++ * 8);
    }
    this.quad(
      x - w / 2,
      y - h / 2,
      w,
      h,
      key === 'panorama' ? 9 : key.startsWith('crest') || key.startsWith('icon-') ? 4 : 3,
      color,
      color,
      texX,
      texY,
      texX + width,
      texY + height,
      radians,
    );
  }
  private glyph(face: Face, char: string) {
    return this.frames[face + char] ?? this.frames[face + (fallback[char] ?? '?')] ?? this.frames['mono?']!;
  }
  width(value: string, size: number, face: Face = 'signal') {
    let span = 0;
    for (const char of value) {
      const frame = this.glyph(face, char);
      span += size * (frame[7] / frame[4] + (face === 'display' ? kit.headingTrack : 0));
    }
    return span;
  }
  text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    face: Face = 'signal',
    align: 'left' | 'center' | 'right' = 'left',
    maxWidth = Infinity,
    radians = 0,
  ) {
    const span = this.width(value, size, face);
    if (span <= 0 || maxWidth <= 0) return;
    const factor = Math.min(1, maxWidth / span);
    const cosine = Math.cos(radians),
      sine = Math.sin(radians);
    let left = x - (align === 'left' ? 0 : align === 'center' ? 0.5 : 1) * span * factor;
    const tint = packed(color);
    for (const char of value) {
      const [texX, texY, w, h, units, bearing, top, advance] = this.glyph(face, char);
      const scale = size / units;
      if (char !== ' ') {
        // Rotate each glyph around the label's shared anchor, including its bearing.
        const along = left - x + (bearing + w / 2) * scale * factor;
        const down = (top + h / 2) * scale;
        this.quad(
          x + cosine * along - sine * down - (w * scale * factor) / 2,
          y + sine * along + cosine * down - (h * scale) / 2,
          w * scale * factor,
          h * scale,
          4,
          tint,
          tint,
          texX,
          texY,
          texX + w,
          texY + h,
          radians,
        );
      }
      left += (advance * scale + (face === 'display' ? size * kit.headingTrack : 0)) * factor;
    }
  }
}
