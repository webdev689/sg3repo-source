// The region supplies positions, the mission WebAssembly instance owns contacts,
// support collapse and cuts. Order changes keep the same area's damage.
import { basis, zoom } from '../render/geometry.ts';
import type { G, Camera, Point, Colour } from '../render/g.ts';
import { depthOf } from '../scene/fragments.ts';
import { drawCoverPanel, drawImpact, type ImpactArt } from './impactArt.ts';
import { blockWidth, blockDepth, cityHeights, cityLots, loadingBay } from './cityBlocks.ts';
import { siteFrame } from './siteKit.ts';
import { wallParts } from './ramparts.ts';
import type { Region, Landmark } from './regions.ts';

type Geometry = { id: string; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number };
export type FieldPart = Geometry & { kind: 'rail' | 'shell' | 'bay'; paint: Colour };
type Changed = { id: number; hp: number; scar: number; dx: number; dz: number; at: number };
export type Cut = { x: number; z: number; depth: number; radius: number };
type Snapshot = { contact?: { id: number; x: number; y: number; z: number }; parts: Changed[]; craters: Cut[] };
type Door = {
  memory: WebAssembly.Memory;
  field_clear(): void;
  field_part(...args: number[]): number;
  field_blocked(...args: number[]): number;
  field_fire(...args: number[]): number;
  field_state(): bigint;
  release(at: number, length: number): void;
};
export type Strike = 'shot' | 'blast' | 'ram';

export function cityFrame(h: Landmark) {
  const { p, mirror } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
  return {
    p,
    mirror,
    local: (x: number, z: number) => {
      const a = x - h.x,
        b = z - h.z;
      return {
        x: mirror * (a * Math.cos(h.angle) + b * Math.sin(h.angle)),
        z: b * Math.cos(h.angle) - a * Math.sin(h.angle),
      };
    },
  };
}
export function fieldParts(op: Region): FieldPart[] {
  const pieces: FieldPart[] = [];
  const row = (name: string, x: number, y: number, z: number, angle: number) => {
    for (let i = 0; i < 4; i++) {
      const k = (i - 1.5) * 0.96,
        h = i === 0 || i === 3 ? 1.8 : 1.2;
      pieces.push({
        id: name + '-' + i,
        kind: 'rail',
        x: x + k * Math.cos(angle),
        z: z + k * Math.sin(angle),
        y: y + h / 2,
        w: 0.96,
        h,
        d: 0.68,
        yaw: -angle,
        paint: i === 0 || i === 3 ? 0x605549 : 0x4a6160,
      });
    }
  };
  for (const h of op.landmarks) {
    const { p, mirror } = cityFrame(h);
    if (h.kind === 'city') {
      const add = (part: Geometry, kind: FieldPart['kind'], paint: Colour = 0x858581) => {
        const [x, y, z] = p(part.x, part.y, part.z);
        pieces.push({ ...part, kind, x, y, z, yaw: -h.angle - mirror * part.yaw, paint });
      };
      for (const b of wallParts()) add(b, b.fixed ? 'shell' : 'bay');
      const bay = loadingBay;
      add(
        {
          id: 'shutter',
          x: bay.x,
          z: bay.z,
          y: bay.base + bay.height / 2,
          w: bay.width,
          h: bay.height,
          d: 0.45,
          yaw: 0,
        },
        'bay',
        0x98633d,
      );
      const heights = cityHeights(h.seed);
      const shell = (x: number, z: number, w: number, d: number, base: number, top: number) =>
        add({ id: 'block-' + pieces.length, x, z, y: (base + top) / 2, w, h: top - base, d, yaw: 0 }, 'shell');
      cityLots.forEach(({ x, z }, i) => {
        const top = heights[i]!;
        if (x !== bay.x || z !== bay.back) {
          shell(x, z, blockWidth, blockDepth, 0, top);
          return;
        }
        const soffit = bay.base + bay.height;
        shell(x, z, blockWidth, blockDepth, soffit, top);
        shell(x, z - blockDepth / 4, blockWidth, blockDepth / 2, 0, soffit);
        const w = (blockWidth - bay.width) / 2;
        for (const s of [-1, 1]) shell(x + (s * (bay.width + w)) / 2, z + blockDepth / 4, w, blockDepth / 2, 0, soffit);
      });
      for (const sign of [-1, 1]) row('apron' + sign, ...p(sign * 9.8, 0, 61), h.angle);
    } else if (h.kind !== 'platform') {
      for (const sign of [-1, 1]) {
        const [x, , z] = p(sign * 6, 0, 43.7);
        row(h.kind + sign, x, op.height(x, z) - 0.035, z, h.angle);
      }
    }
  }
  for (const site of op.sites) {
    for (const s of [-1, 1]) {
      const x = site.x + Math.cos(site.angle) * s * 7 - Math.sin(site.angle) * 29;
      const z = site.z + Math.sin(site.angle) * s * 7 + Math.cos(site.angle) * 29;
      if (op.roadDistance(x, z) > 5.7 && op.height(x, z) > 1)
        row('yard-' + site.kind + s, x, op.height(x, z) - 0.035, z, site.angle);
    }
  }
  return pieces;
}

/** Invert the actual camera projection, including phone and ultrawide framing. */
export function fieldRay(camera: Camera, width: number, height: number, u = 0.5, v = 0.5): Point {
  const { F, R, U, scale } = basis(camera);
  const k = (scale * zoom(width, height)[1] * height) / 2;
  const vec = F.map((f, i) => f + (R[i]! * (u - 0.5) * width + U[i]! * (0.5 - v) * height) / k);
  const n = Math.hypot(...vec);
  return [vec[0]! / n, vec[1]! / n, vec[2]! / n];
}

export class FieldDamage {
  readonly parts: FieldPart[];
  readonly region: Region;
  private readonly door: Door;
  private readonly city?: ReturnType<typeof cityFrame>;
  private readonly changed = new Map<string, Changed>();
  private readonly effects = new Map<number, { e: ImpactArt; at: number }>();
  private readonly tiles = new Map<number, string>();
  private readonly railRows: FieldPart[];
  private groundEffects: { e: ImpactArt; at: number }[] = [];
  craters: Cut[] = [];
  version = 0;
  wallKey = '';
  constructor(region: Region, engine: WebAssembly.Instance) {
    this.region = region;
    this.parts = fieldParts(region);
    this.railRows = this.parts.filter((p) => p.kind === 'rail');
    const city = region.landmarks.find((p) => p.kind === 'city');
    if (city) this.city = cityFrame(city);
    this.door = engine.exports as unknown as Door;
    this.reset();
  }
  reset() {
    this.door.field_clear();
    for (const p of this.parts)
      if (!this.door.field_part(p.x, p.y, p.z, p.w, p.h, p.d, p.yaw, p.kind === 'shell' ? 0 : p.kind === 'bay' ? 1 : 2))
        throw new Error('Unsupported operation geometry ' + p.id);
    this.effects.clear();
    this.tiles.clear();
    this.changed.clear();
    this.craters = [];
    this.groundEffects.length = 0;
    this.wallKey = '';
    this.version++;
  }
  hp = (id: string) => this.changed.get(id)?.hp ?? 4;
  get broken() {
    return [...this.changed.values()].filter((h) => h.hp === 0).length;
  }
  getScars() {
    return [...this.changed.values()];
  }
  get state() {
    return {
      broken: this.broken,
      cuts: this.craters.length,
      damaged: this.changed.size - this.broken,
      version: this.version,
    };
  }
  blocked(x: number, feet: number, z: number, r = 0.38, h = 1.79) {
    return !!this.door.field_blocked(x, feet, z, r, h);
  }
  grade = (x: number, z: number) => this.region.height(x, z) - depthOf(this.craters, x, z);
  tileKey(id: number) {
    return this.tiles.get(id) ?? '';
  }
  private sync(time: number) {
    const answer = this.door.field_state(),
      ptr = Number(answer >> 32n),
      size = Number(answer & 0xffffffffn);
    let snap: Snapshot;
    try {
      snap = JSON.parse(new TextDecoder().decode(new Uint8Array(this.door.memory.buffer, ptr, size))) as Snapshot;
    } finally {
      this.door.release(ptr, size);
    }
    let walls = '';
    for (const hit of snap.parts) {
      const part = this.parts[hit.id]!,
        prev = this.changed.get(part.id);
      const key = hit.id + '=' + hit.hp + ',';
      if (part.kind === 'bay') walls += key;
      if (prev?.hp === hit.hp) continue;
      this.changed.set(part.id, hit);
      const y = part.y - part.h / 2 + hit.scar;
      const c = snap.contact;
      const pt: Point = c?.id === hit.id ? [c.x, c.y, c.z] : [part.x, y, part.z];
      this.effects.set(hit.id, {
        at: time,
        e: { ...part, dx: hit.dx, dz: hit.dz, seed: hit.id + 1, broken: hit.hp === 0, hit: pt },
      });
    }
    this.wallKey = walls;
    this.craters = snap.craters;
    this.tiles.clear();
    const n = this.region.radius / 64;
    for (const cut of this.craters) {
      const tile = (v: number) => Math.floor((v + this.region.radius) / 128);
      for (let i = tile(cut.x - cut.radius); i <= tile(cut.x + cut.radius); i++)
        for (let j = tile(cut.z - cut.radius); j <= tile(cut.z + cut.radius); j++) {
          const id = i + n * j;
          this.tiles.set(id, this.tileKey(id) + '/' + cut.x + ',' + cut.z + ',' + cut.radius);
        }
    }
    this.version++;
  }
  private soil(x: number, z: number) {
    const op = this.region;
    if (Math.max(Math.abs(x), Math.abs(z)) > op.radius - 4 || op.height(x, z) < 0.65 || op.roadDistance(x, z) < 10)
      return false;
    if (op.sites.some((s) => Math.hypot(s.x - x, s.z - z) < 37)) return false;
    if (op.landmarks.some((s) => s.kind !== 'city' && Math.hypot(s.x - x, s.z - z) < s.radius + 3)) return false;
    if (this.city) {
      const a = this.city.local(x, z);
      if ((Math.abs(a.x) < 64 && Math.abs(a.z) < 56) || (Math.abs(a.x) < 7 && a.z > 0 && a.z < 212)) return false;
    }
    return true;
  }
  fire(cam: Camera, dir: Point, action: Strike, time: number) {
    const origin: Point = [cam.x, cam.y, cam.z];
    const point = (n: number): Point => [cam.x + dir[0] * n, cam.y + dir[1] * n, cam.z + dir[2] * n];
    const clear = (n: number) => {
      const [x, y, z] = point(n);
      return y - Math.max(0, this.grade(x, z));
    };
    const reach = action === 'ram' ? 3.25 : 900;
    let end = reach,
      soil = false;
    for (let t = 0.3; t <= reach; t += 0.45)
      if (clear(t) <= 0) {
        let a = Math.max(0, t - 0.45),
          b = t;
        for (let i = 0; i < 14; i++) {
          const v = (a + b) / 2;
          if (clear(v) > 0) a = v;
          else b = v;
        }
        end = b;
        const [x, , z] = point(b);
        soil = this.soil(x, z);
        break;
      }
    const prior = this.craters.length;
    if (
      !this.door.field_fire(
        ...origin,
        ...dir,
        end,
        action === 'shot' ? 0 : action === 'blast' ? 1 : 2,
        time,
        Number(soil),
      )
    )
      return 'No damage';
    const last = this.effects.size;
    this.sync(time);
    if (this.craters.length > prior) {
      const [x, y, z] = point(end);
      this.groundEffects.push({
        at: time,
        e: {
          x,
          y,
          z,
          h: 0.28,
          w: 1.5,
          d: 0.6,
          yaw: 0,
          seed: prior + 11,
          dx: dir[0],
          dz: dir[2],
          paint: 0x69503e,
          broken: true,
        },
      });
      return 'Ground strike';
    }
    if ([...this.effects.values()].some((v) => v.at === time && v.e.broken)) return 'Breached';
    return this.effects.size !== last || [...this.changed.values()].some((v) => v.at === time) ? 'Hit' : 'No change';
  }
  draw(
    g: G,
    revision: string,
    time: number,
    steady: boolean,
    visible: (x: number, z: number, r: number, y: number, h: number) => 'both' | 'light' | 'visible' | undefined,
  ) {
    // One static buffer per row. Losing a bearing must not rebuild the
    // intact barricades in other yards or draw distant rows behind the eye.
    for (let i = 0; i < this.railRows.length; i += 4) {
      const first = this.railRows[i]!;
      const usage = visible(first.x, first.z, 4, first.y, 1.5);
      if (!usage) continue;
      let key = revision;
      for (let j = i; j < i + 4; j++) {
        const item = this.changed.get(this.railRows[j]!.id);
        if (item) key += '/' + j + ':' + item.hp + ':' + item.scar;
      }
      g.cache(
        'ops-cover' + i,
        () => {
          for (let j = i; j < i + 4; j++) {
            const part = this.railRows[j]!,
              hit = this.changed.get(part.id);
            drawCoverPanel(
              g,
              part.x,
              part.y - part.h / 2,
              part.z,
              part.yaw,
              part.h,
              hit?.hp ?? 4,
              hit?.scar ?? 0,
              j,
              part.paint,
            );
          }
        },
        key,
        usage,
      );
    }
    for (const [i, { e, at }] of this.effects) {
      const age = time - at;
      if (!e.broken && age > 2.4) {
        this.effects.delete(i);
        continue;
      }
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) > 390) continue;
      drawImpact(g, e, age, this.grade, steady);
    }
    for (const { e, at } of this.groundEffects) {
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) < 390) drawImpact(g, e, time - at, this.grade, steady);
    }
  }
}
